import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AppDatabase } from '../database/client'
import * as schema from '../database/schema'
import { seedDatabase } from '../database/seed'
import { sumMovements } from '../repositories/inventory.repository'
import { findProductById } from '../repositories/products.repository'
import { setupAdmin } from './auth.service'
import { chargeOrder } from './billing.service'
import { openShift } from './cash.service'
import { createCategory } from './categories.service'
import { listInventory, listMovements, recordMovement } from './inventory.service'
import { addItem, cancelOrder, changeItemQuantity, createOrder } from './orders.service'
import { createProduct, editProduct } from './products.service'

let db: AppDatabase
let soda: string
let delivery: string

const stockOf = (id: string): number => findProductById(db, id)!.stock

async function sell(productId: string, quantity: number): Promise<string> {
  const order = createOrder(db, { type: 'COUNTER', tableId: null, label: null })
  addItem(db, order.id, { productId, quantity })
  return order.id
}

function charge(orderId: string, amount: number): void {
  chargeOrder(db, orderId, { includeTip: false, tenders: [{ methodId: 'cash', amount }] })
}

beforeEach(async () => {
  db = drizzle(new Database(':memory:'), { schema }) as AppDatabase
  migrate(db, { migrationsFolder: 'src/main/database/migrations' })
  seedDatabase(db)
  await setupAdmin(db, { name: 'Veronica', username: 'veronica', password: 'helechos123' })
  const drinks = createCategory(db, { name: 'Bebidas' })
  const base = { categoryId: drinks.id, description: null, cost: null, sku: null, minStock: 5 }
  soda = createProduct(db, { ...base, name: 'Gaseosa', price: 5_000, trackInventory: true }).id
  delivery = createProduct(db, {
    ...base,
    name: 'Domicilio',
    price: 4_000,
    trackInventory: false
  }).id
  await openShift(db, { openingAmount: 0, password: 'helechos123' })
})

describe('manual movements', () => {
  it('first count is the initial stock, later counts record the difference', () => {
    recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 24, reason: null })
    expect(stockOf(soda)).toBe(24)

    recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 20, reason: 'Conteo del lunes' })
    expect(stockOf(soda)).toBe(20)

    const [adjustment, initial] = listMovements(db, soda)
    expect(initial).toMatchObject({ type: 'INITIAL', quantity: 24, stockAfter: 24 })
    expect(adjustment).toMatchObject({ type: 'ADJUSTMENT', quantity: -4, stockAfter: 20 })
  })

  it('purchases add, waste subtracts and needs a reason', () => {
    recordMovement(db, { productId: soda, kind: 'PURCHASE', quantity: 50, reason: 'Proveedor' })
    recordMovement(db, { productId: soda, kind: 'WASTE', quantity: 2, reason: 'Botellas rotas' })
    expect(stockOf(soda)).toBe(48)
    expect(() =>
      recordMovement(db, { productId: soda, kind: 'WASTE', quantity: 1, reason: null })
    ).toThrow('motivo')
  })

  it('an adjustment after the first count needs a reason', () => {
    recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 10, reason: null })
    expect(() =>
      recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 8, reason: null })
    ).toThrow('motivo')
    expect(stockOf(soda)).toBe(10)
  })

  it('refuses products that do not track inventory', () => {
    expect(() =>
      recordMovement(db, { productId: delivery, kind: 'PURCHASE', quantity: 5, reason: null })
    ).toThrow('no controla inventario')
  })
})

describe('sales', () => {
  it('discounts stock only when the bill is charged (RN-27)', async () => {
    recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 10, reason: null })
    const order = await sell(soda, 3)
    expect(stockOf(soda)).toBe(10) // added to the bill, not charged yet

    charge(order, 15_000)
    expect(stockOf(soda)).toBe(7)
    expect(listMovements(db, soda)[0]).toMatchObject({
      type: 'SALE',
      quantity: -3,
      receiptNumber: 1
    })
  })

  it('sums every line of the same product, even at different prices', async () => {
    recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 10, reason: null })
    const order = await sell(soda, 2)
    editProduct(db, soda, {
      categoryId: findProductById(db, soda)!.categoryId,
      name: 'Gaseosa',
      description: null,
      price: 6_000,
      cost: null,
      sku: null,
      trackInventory: true,
      minStock: 5
    })
    addItem(db, order, { productId: soda, quantity: 1 }) // new line at the new price
    charge(order, 16_000)
    expect(stockOf(soda)).toBe(7)
  })

  it('does not touch stock for removed lines or cancelled bills (RN-28)', async () => {
    recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 10, reason: null })
    const cancelled = await sell(soda, 4)
    cancelOrder(db, cancelled)

    const order = await sell(soda, 3)
    const detail = addItem(db, order, { productId: delivery, quantity: 1 })
    const sodaLine = detail.items.find((item) => item.productId === soda)!
    changeItemQuantity(db, sodaLine.id, 1)
    charge(order, 9_000)

    expect(stockOf(soda)).toBe(9)
  })

  it('allows selling with no stock, going negative (RN-29)', async () => {
    const order = await sell(soda, 2)
    charge(order, 10_000)
    expect(stockOf(soda)).toBe(-2)
  })

  it('ignores products that do not track inventory', async () => {
    const order = await sell(delivery, 1)
    charge(order, 4_000)
    expect(stockOf(delivery)).toBe(0)
    expect(listMovements(db, delivery)).toEqual([])
  })
})

it('the cached stock always equals the sum of the movements', async () => {
  recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 30, reason: null })
  recordMovement(db, { productId: soda, kind: 'PURCHASE', quantity: 12, reason: null })
  recordMovement(db, { productId: soda, kind: 'WASTE', quantity: 1, reason: 'Vencida' })
  charge(await sell(soda, 5), 25_000)
  recordMovement(db, { productId: soda, kind: 'RETURN', quantity: 1, reason: null })
  recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 35, reason: 'Conteo' })

  expect(stockOf(soda)).toBe(35)
  expect(sumMovements(db, soda)).toBe(stockOf(soda))
})

it('a product that sold out is still "counted": its next count needs a reason', async () => {
  const counted = (): boolean => listInventory(db).find((item) => item.id === soda)!.counted
  expect(counted()).toBe(false)

  recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 2, reason: null })
  charge(await sell(soda, 2), 10_000)
  expect(stockOf(soda)).toBe(0)
  expect(counted()).toBe(true)

  expect(() =>
    recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 5, reason: null })
  ).toThrow('motivo')
})
