import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AppDatabase } from '../database/client'
import * as schema from '../database/schema'
import { seedDatabase } from '../database/seed'
import { setupAdmin } from './auth.service'
import { chargeOrder } from './billing.service'
import { getShiftSummary, openShift } from './cash.service'
import { createCategory } from './categories.service'
import { recordMovement } from './inventory.service'
import { createTable } from './tables.service'
import { createModifier } from './modifiers.service'
import {
  addItem,
  createOrder,
  setDeliveryFee,
  setDiscount,
  setItemModifiers,
  setOrderType
} from './orders.service'
import { buildReceipt } from './printing.service'
import { createProduct } from './products.service'
import { getSalesReport } from './reports.service'
import { editBusiness } from './settings.service'
import { voidSale } from './void.service'

const PASSWORD = 'helechos123'
let db: AppDatabase
let burger: string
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
  await setupAdmin(db, { name: 'Veronica', username: 'veronica', password: PASSWORD })
  await openShift(db, { openingAmount: 100_000, password: PASSWORD })
  food = createCategory(db, { name: 'Comida' }).id
  burger = createProduct(db, {
    categoryId: food,
    name: 'Hamburguesa',
    description: null,
    price: 24_000,
    cost: null,
    sku: null,
    trackInventory: true,
    minStock: null
  }).id
  recordMovement(db, { productId: burger, kind: 'COUNT', quantity: 10, reason: null })
})

const cash = (amount: number): object => ({
  includeTip: false,
  tenders: [{ methodId: 'cash', amount }]
})

describe('additions on a product', () => {
  it('mixes configured additions and typed ones, and the line price includes them', () => {
    const cheese = createModifier(db, { name: 'Queso extra', price: 3_000, categoryIds: [food] }).id
    const id = createOrder(db, { type: 'COUNTER', tableId: null, label: null }).id
    const line = addItem(db, id, { productId: burger, quantity: 2 }).items[0]

    const bill = setItemModifiers(db, line.id, {
      modifierIds: [cheese],
      custom: [{ name: 'Salsa de ajo', price: 2_000 }]
    })
    expect(bill.items[0]).toMatchObject({
      unitPrice: 29_000,
      lineTotal: 58_000,
      modifiers: [
        { modifierId: cheese, name: 'Queso extra', price: 3_000 },
        { modifierId: null, name: 'Salsa de ajo', price: 2_000 }
      ]
    })

    // Saving again replaces them: the typed one can be removed.
    const updated = setItemModifiers(db, line.id, { modifierIds: [cheese], custom: [] })
    expect(updated.items[0]).toMatchObject({ unitPrice: 27_000, lineTotal: 54_000 })
  })

  it('a typed addition needs a name', () => {
    const id = createOrder(db, { type: 'COUNTER', tableId: null, label: null }).id
    const line = addItem(db, id, { productId: burger }).items[0]
    expect(() =>
      setItemModifiers(db, line.id, { modifierIds: [], custom: [{ name: ' ', price: 2_000 }] })
    ).toThrow()
  })

  it('is charged and printed under its product', () => {
    const id = createOrder(db, { type: 'COUNTER', tableId: null, label: null }).id
    const line = addItem(db, id, { productId: burger }).items[0]
    setItemModifiers(db, line.id, {
      modifierIds: [],
      custom: [{ name: 'Salsa de ajo', price: 2_000 }]
    })
    chargeOrder(db, id, cash(26_000))
    expect(buildReceipt(db, id).items[0]).toMatchObject({
      name: 'Hamburguesa',
      unitPrice: 26_000,
      modifiers: [{ name: 'Salsa de ajo', price: 2_000 }]
    })
  })
})

describe('order type without a table', () => {
  it('can switch between eat here, pick up and delivery; leaving delivery clears the fee', () => {
    const id = createOrder(db, { type: 'COUNTER', tableId: null, label: 'Juan' }).id
    expect(setOrderType(db, id, 'TAKEAWAY').type).toBe('TAKEAWAY')
    expect(setOrderType(db, id, 'DELIVERY').type).toBe('DELIVERY')
    setDeliveryFee(db, id, 5_000)
    expect(setOrderType(db, id, 'TAKEAWAY')).toMatchObject({ type: 'TAKEAWAY', deliveryFee: 0 })
  })

  it('a table bill keeps its type', () => {
    const table = createTable(db, { name: 'Mesa 1', capacity: 4 }).id
    const id = createOrder(db, { type: 'DINE_IN', tableId: table, label: null }).id
    expect(() => setOrderType(db, id, 'DELIVERY')).toThrow('no cambia de tipo')
  })

  it('without tables (a bar), an old table bill can become eat here, pick up or delivery', () => {
    const table = createTable(db, { name: 'Mesa 1', capacity: 4 }).id
    const id = createOrder(db, { type: 'DINE_IN', tableId: table, label: 'Dahy' }).id
    editBusiness(db, {
      name: 'Los Helechos',
      nit: null,
      phone: null,
      address: null,
      taxEnabled: false,
      taxRateBp: 1900,
      tipEnabled: true,
      tipRateBp: 1000,
      useTables: false,
      dayEndHour: 6
    })
    expect(setOrderType(db, id, 'COUNTER')).toMatchObject({
      type: 'COUNTER',
      tableId: null,
      label: 'Dahy'
    })
  })
})

describe('delivery orders', () => {
  const delivery = (): string => {
    const id = createOrder(db, { type: 'DELIVERY', tableId: null, label: 'Calle 10' }).id
    addItem(db, id, { productId: burger })
    return id
  }

  it('the fee is typed per order, can change, and is added to the total', () => {
    const id = delivery()
    expect(setDeliveryFee(db, id, 5_000).deliveryFee).toBe(5_000)
    expect(setDeliveryFee(db, id, 7_000).deliveryFee).toBe(7_000)
    const paid = chargeOrder(db, id, cash(50_000))
    expect(paid).toMatchObject({ subtotal: 24_000, deliveryFee: 7_000, total: 31_000 })
  })

  it('has no tax, tip or discount on the fee', async () => {
    editBusiness(db, {
      name: 'Los Helechos',
      nit: null,
      phone: null,
      address: null,
      taxEnabled: true,
      taxRateBp: 1_000,
      tipEnabled: true,
      tipRateBp: 1_000
    })
    const id = delivery()
    setDeliveryFee(db, id, 6_000)
    setDiscount(db, id, { type: 'PERCENT', value: 5_000, reason: null }) // 50 %
    const paid = chargeOrder(db, id, {
      includeTip: true,
      tenders: [{ methodId: 'cash', amount: 30_000 }]
    })
    // 24.000 - 12.000 = 12.000; IVA 1.200; tip 1.200; + 6.000 delivery
    expect(paid).toMatchObject({
      taxAmount: 1_200,
      tipAmount: 1_200,
      deliveryFee: 6_000,
      total: 20_400
    })
  })

  it('only delivery orders have a fee', () => {
    const id = createOrder(db, { type: 'TAKEAWAY', tableId: null, label: null }).id
    expect(() => setDeliveryFee(db, id, 5_000)).toThrow('Solo los domicilios')
  })

  it('is reported apart from sales, and the closing shows what the delivery person gets', () => {
    const id = delivery()
    setDeliveryFee(db, id, 5_000)
    chargeOrder(db, id, cash(29_000))

    expect(getSalesReport(db, today()).summary).toMatchObject({
      netSales: 24_000,
      deliveryTotal: 5_000,
      deliveryCount: 1,
      collected: 29_000
    })
    expect(getShiftSummary(db)).toMatchObject({ expectedCash: 129_000, deliveryFees: 5_000 })
    expect(buildReceipt(db, id)).toMatchObject({ deliveryFee: 5_000, total: 29_000 })
  })

  it('voiding gives the fee back too, and reopening keeps it', async () => {
    const id = delivery()
    setDeliveryFee(db, id, 5_000)
    chargeOrder(db, id, cash(29_000))
    const { reopenedOrderId } = await voidSale(db, id, {
      reason: 'Error',
      restock: true,
      reopen: true,
      authorizer: { username: null, password: PASSWORD }
    })
    expect(getShiftSummary(db)).toMatchObject({ expectedCash: 100_000, deliveryFees: 0 })
    expect(chargeOrder(db, reopenedOrderId!, cash(29_000)).deliveryFee).toBe(5_000)
  })
})
