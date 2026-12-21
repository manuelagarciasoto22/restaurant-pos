import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AppDatabase } from '../database/client'
import * as schema from '../database/schema'
import { seedDatabase } from '../database/seed'
import { setupAdmin } from './auth.service'
import { chargeOrder } from './billing.service'
import { openShift } from './cash.service'
import { createCategory } from './categories.service'
import { createModifier } from './modifiers.service'
import {
  addItem,
  createOrder,
  getOrderDetail,
  listOpenOrders,
  setDiscount,
  setItemModifiers
} from './orders.service'
import { createProduct } from './products.service'
import { getSalesReport } from './reports.service'
import { createTable, listTables } from './tables.service'
import { moveItems, moveOrderToTable } from './transfer.service'

let db: AppDatabase
let burger: string
let beer: string
let mesa1: string
let mesa2: string
let food: string

const today = (): { from: string; to: string } => {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return { from: start.toISOString(), to: end.toISOString() }
}

beforeEach(async () => {
  db = drizzle(new Database(':memory:'), { schema }) as AppDatabase
  migrate(db, { migrationsFolder: 'src/main/database/migrations' })
  seedDatabase(db)
  await setupAdmin(db, { name: 'Veronica', username: 'veronica', password: 'helechos123' })
  await openShift(db, { openingAmount: 0, password: 'helechos123' })
  food = createCategory(db, { name: 'Comida' }).id
  const product = (name: string, price: number): string =>
    createProduct(db, {
      categoryId: food,
      name,
      description: null,
      price,
      cost: null,
      sku: null,
      trackInventory: false,
      minStock: null
    }).id
  burger = product('Hamburguesa', 24_000)
  beer = product('Cerveza', 6_000)
  mesa1 = createTable(db, { name: 'Mesa 1', capacity: 4, zone: 'Salón' }).id
  mesa2 = createTable(db, { name: 'Mesa 2', capacity: 4, zone: 'Terraza' }).id
})

// Mesa 1 with 2 burgers and 3 beers (66.000).
const openBill = (): string => {
  const id = createOrder(db, { type: 'DINE_IN', tableId: mesa1, label: null }).id
  addItem(db, id, { productId: burger, quantity: 2 })
  addItem(db, id, { productId: beer, quantity: 3 })
  return id
}
const lines = (orderId: string): [string, number][] =>
  getOrderDetail(db, orderId).items.map((i) => [i.productName, i.quantity])

describe('zones', () => {
  it('tables keep their zone, and it is optional', () => {
    createTable(db, { name: 'Barra 1', capacity: null })
    expect(listTables(db).map((t) => [t.name, t.zone])).toEqual([
      ['Mesa 1', 'Salón'],
      ['Mesa 2', 'Terraza'],
      ['Barra 1', null]
    ])
  })
})

describe('moving a bill to another table', () => {
  it('keeps everything and only changes the table', () => {
    const id = openBill()
    setDiscount(db, id, { type: 'PERCENT', value: 1_000, reason: null })
    const moved = moveOrderToTable(db, id, { tableId: mesa2 })
    expect(moved).toMatchObject({ tableName: 'Mesa 2', subtotal: 66_000, discountAmount: 6_600 })
    expect(moved.items).toHaveLength(2)
  })

  it('only table bills change table', () => {
    const id = createOrder(db, { type: 'TAKEAWAY', tableId: null, label: 'Juan' }).id
    expect(() => moveOrderToTable(db, id, { tableId: mesa2 })).toThrow('Solo las cuentas de mesa')
  })
})

describe('splitting a bill', () => {
  it('passes part of a line to a new bill on the same table', () => {
    const id = openBill()
    const beerLine = getOrderDetail(db, id).items.find((i) => i.productName === 'Cerveza')!
    const { source, target } = moveItems(db, id, {
      items: [{ itemId: beerLine.id, quantity: 1 }],
      target: { kind: 'new', label: 'Juan' }
    })

    expect(lines(source.id)).toEqual([
      ['Hamburguesa', 2],
      ['Cerveza', 2]
    ])
    expect(source.subtotal).toBe(60_000)
    expect(target).toMatchObject({ tableName: 'Mesa 1', label: 'Juan', subtotal: 6_000 })
    expect(lines(target.id)).toEqual([['Cerveza', 1]])
  })

  it('each part is charged on its own', () => {
    const id = openBill()
    const burgerLine = getOrderDetail(db, id).items[0]
    const { target } = moveItems(db, id, {
      items: [{ itemId: burgerLine.id, quantity: 1 }],
      target: { kind: 'new', label: null }
    })
    const first = chargeOrder(db, target.id, {
      includeTip: false,
      tenders: [{ methodId: 'cash', amount: 24_000 }]
    })
    const second = chargeOrder(db, id, {
      includeTip: false,
      tenders: [{ methodId: 'card', amount: 42_000 }]
    })
    expect([first.receiptNumber, second.receiptNumber]).toEqual([1, 2])
    expect(getSalesReport(db, today()).summary).toMatchObject({ salesCount: 2, netSales: 66_000 })
  })

  it('a moved line keeps its options and price', () => {
    const extra = createModifier(db, { name: 'Extra queso', price: 3_000, categoryIds: [food] }).id
    const id = openBill()
    const line = getOrderDetail(db, id).items[0]
    setItemModifiers(db, line.id, { modifierIds: [extra], custom: [] })
    const { target } = moveItems(db, id, {
      items: [{ itemId: line.id, quantity: 1 }],
      target: { kind: 'new', label: null }
    })
    expect(target.items[0]).toMatchObject({
      productName: 'Hamburguesa',
      unitPrice: 27_000,
      modifiers: [{ name: 'Extra queso', price: 3_000 }]
    })
  })

  it('cannot move everything to a new bill, or more than there is', () => {
    const id = openBill()
    const [burgerLine, beerLine] = getOrderDetail(db, id).items
    expect(() =>
      moveItems(db, id, {
        items: [
          { itemId: burgerLine.id, quantity: 2 },
          { itemId: beerLine.id, quantity: 3 }
        ],
        target: { kind: 'new', label: null }
      })
    ).toThrow('Deja al menos un producto')
    expect(() =>
      moveItems(db, id, {
        items: [{ itemId: beerLine.id, quantity: 4 }],
        target: { kind: 'new', label: null }
      })
    ).toThrow('Solo hay 3')
  })
})

describe('joining bills', () => {
  it('moving everything into another bill closes this one as joined, not cancelled', () => {
    const id = openBill()
    const other = createOrder(db, { type: 'DINE_IN', tableId: mesa2, label: null }).id
    addItem(db, other, { productId: beer, quantity: 1 })
    const items = getOrderDetail(db, id).items.map((i) => ({ itemId: i.id, quantity: i.quantity }))

    const { source, target } = moveItems(db, id, {
      items,
      target: { kind: 'existing', orderId: other }
    })
    expect(source).toMatchObject({ status: 'CANCELLED', mergedInto: other, subtotal: 0 })
    expect(target.subtotal).toBe(72_000)
    expect(listOpenOrders(db).map((o) => o.id)).toEqual([other])
    expect(getSalesReport(db, today()).summary.cancelledCount).toBe(0)
  })
})
