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
import {
  addItem,
  changeItemQuantity,
  createOrder,
  removeDiscount,
  setDiscount
} from './orders.service'
import { createProduct } from './products.service'
import { getSalesReport } from './reports.service'
import { editBusiness } from './settings.service'

let db: AppDatabase
let burger: string
let orderId: string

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
  const food = createCategory(db, { name: 'Comida' })
  burger = createProduct(db, {
    categoryId: food.id,
    name: 'Hamburguesa',
    description: null,
    price: 25_000,
    cost: null,
    sku: null,
    trackInventory: false,
    minStock: null
  }).id
  await openShift(db, { openingAmount: 0, password: 'helechos123' })
  orderId = createOrder(db, { type: 'COUNTER', tableId: null, label: null }).id
  addItem(db, orderId, { productId: burger, quantity: 2 }) // 50.000
})

const auditActions = (): string[] =>
  db.$client
    .prepare("select action from audit_logs where action like 'DISCOUNT%' order by rowid")
    .all()
    .map((row) => (row as { action: string }).action)

describe('discounts on an open bill', () => {
  it('a percentage follows the subtotal as products change', () => {
    expect(
      setDiscount(db, orderId, { type: 'PERCENT', value: 1000, reason: null }).discountAmount
    ).toBe(5_000)
    const detail = addItem(db, orderId, { productId: burger, quantity: 1 }) // 75.000
    expect(detail.discountAmount).toBe(7_500)
  })

  it('a fixed amount is capped when products are removed', () => {
    setDiscount(db, orderId, { type: 'AMOUNT', value: 40_000, reason: 'Cortesía' })
    const line = addItem(db, orderId, { productId: burger, quantity: 0 + 1 }).items[0]
    const detail = changeItemQuantity(db, line.id, 1) // 25.000 left
    expect(detail.discountAmount).toBe(25_000)
    expect(detail.discountReason).toBe('Cortesía')
  })

  it('is recorded every time it is applied or removed', () => {
    setDiscount(db, orderId, { type: 'PERCENT', value: 1000, reason: null })
    setDiscount(db, orderId, { type: 'AMOUNT', value: 3_000, reason: null })
    expect(removeDiscount(db, orderId).discountAmount).toBe(0)
    expect(auditActions()).toEqual(['DISCOUNT_APPLIED', 'DISCOUNT_APPLIED', 'DISCOUNT_REMOVED'])
  })

  it('rejects zero, negative and over 100 %', () => {
    expect(() => setDiscount(db, orderId, { type: 'PERCENT', value: 0, reason: null })).toThrow()
    expect(() => setDiscount(db, orderId, { type: 'AMOUNT', value: -1, reason: null })).toThrow()
    expect(() =>
      setDiscount(db, orderId, { type: 'PERCENT', value: 10_001, reason: null })
    ).toThrow('100 %')
  })
})

describe('charging a discounted bill', () => {
  it('tax and tip are calculated after the discount, and the report shows it', () => {
    editBusiness(db, {
      name: 'Los Helechos',
      nit: null,
      phone: null,
      address: null,
      taxEnabled: true,
      taxRateBp: 1900,
      tipEnabled: true,
      tipRateBp: 1000
    })
    setDiscount(db, orderId, { type: 'AMOUNT', value: 10_000, reason: null })
    // 50.000 − 10.000 = 40.000; + 7.600 IVA + 4.000 propina = 51.600
    const paid = chargeOrder(db, orderId, {
      includeTip: true,
      tenders: [{ methodId: 'cash', amount: 51_600 }]
    })
    expect(paid).toMatchObject({
      discountAmount: 10_000,
      taxAmount: 7_600,
      tipAmount: 4_000,
      total: 51_600
    })

    const summary = getSalesReport(db, today()).summary
    expect(summary).toMatchObject({ netSales: 40_000, discountTotal: 10_000, discountCount: 1 })
  })

  it('a 100 % discount is charged without any payment', () => {
    setDiscount(db, orderId, { type: 'PERCENT', value: 10_000, reason: 'Invita la casa' })
    const paid = chargeOrder(db, orderId, { includeTip: false, tenders: [] })
    expect(paid).toMatchObject({ status: 'PAID', total: 0, payments: [] })
  })

  it('a bill with something to pay still needs a payment', () => {
    expect(() => chargeOrder(db, orderId, { includeTip: false, tenders: [] })).toThrow(
      'Falta dinero'
    )
  })
})
