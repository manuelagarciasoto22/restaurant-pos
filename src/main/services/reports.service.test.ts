import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { beforeAll, describe, expect, it } from 'vitest'
import type { AppDatabase } from '../database/client'
import * as schema from '../database/schema'
import { seedDatabase } from '../database/seed'
import { setupAdmin } from './auth.service'
import { chargeOrder } from './billing.service'
import { openShift } from './cash.service'
import { createCategory } from './categories.service'
import { addItem, cancelOrder, createOrder } from './orders.service'
import { createProduct } from './products.service'
import { getSalesReport } from './reports.service'
import { editBusiness } from './settings.service'
import { createTable } from './tables.service'

// Integration test: real services and real migrations on an in-memory database,
// so the report is checked against sales made the same way the app makes them.
let db: AppDatabase

const today = (): { from: string; to: string } => {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return { from: start.toISOString(), to: end.toISOString() }
}

beforeAll(async () => {
  db = drizzle(new Database(':memory:'), { schema }) as AppDatabase
  migrate(db, { migrationsFolder: 'src/main/database/migrations' })
  seedDatabase(db)
  await setupAdmin(db, { name: 'Veronica', username: 'veronica', password: 'helechos123' })
  editBusiness(db, {
    name: 'Los Helechos',
    nit: null,
    phone: null,
    address: null,
    taxEnabled: false,
    taxRateBp: 1900,
    tipEnabled: true,
    tipRateBp: 1000
  })

  const food = createCategory(db, { name: 'Comida' })
  const drinks = createCategory(db, { name: 'Bebidas' })
  const product = (categoryId: string, name: string, price: number): string =>
    createProduct(db, {
      categoryId,
      name,
      description: null,
      price,
      cost: null,
      sku: null,
      trackInventory: false,
      minStock: null
    }).id
  const burger = product(food.id, 'Hamburguesa', 32_000)
  const fries = product(food.id, 'Papas', 6_000)
  const soda = product(drinks.id, 'Gaseosa', 5_000)
  const table = createTable(db, { name: 'Mesa 1', capacity: 4 })

  await openShift(db, { openingAmount: 100_000, password: 'helechos123' })

  // Sale 1: 2 burgers + 2 sodas = 74.000, with 10 % tip = 81.400, Nequi + cash.
  const o1 = createOrder(db, { type: 'DINE_IN', tableId: table.id, label: null })
  addItem(db, o1.id, { productId: burger, quantity: 2 })
  addItem(db, o1.id, { productId: soda, quantity: 2 })
  chargeOrder(db, o1.id, {
    includeTip: true,
    tenders: [
      { methodId: 'nequi', amount: 50_000 },
      { methodId: 'cash', amount: 50_000 }
    ]
  })

  // Sale 2: 1 burger + 1 fries = 38.000, no tip, card.
  const o2 = createOrder(db, { type: 'COUNTER', tableId: null, label: null })
  addItem(db, o2.id, { productId: burger, quantity: 1 })
  addItem(db, o2.id, { productId: fries, quantity: 1 })
  chargeOrder(db, o2.id, { includeTip: false, tenders: [{ methodId: 'card', amount: 38_000 }] })

  // Cancelled: must not count as a sale.
  const o3 = createOrder(db, { type: 'COUNTER', tableId: null, label: null })
  addItem(db, o3.id, { productId: fries, quantity: 3 })
  cancelOrder(db, o3.id)

  // Still open: not charged, must not count either.
  const o4 = createOrder(db, { type: 'COUNTER', tableId: null, label: null })
  addItem(db, o4.id, { productId: soda, quantity: 1 })
})

describe('getSalesReport', () => {
  it('summarizes only charged bills', () => {
    expect(getSalesReport(db, today()).summary).toEqual({
      salesCount: 2,
      netSales: 112_000,
      discountTotal: 0,
      discountCount: 0,
      taxTotal: 0,
      tipTotal: 7_400,
      deliveryTotal: 0,
      deliveryCount: 0,
      collected: 119_400,
      averageTicket: 56_000,
      cancelledCount: 1,
      cancelledValue: 18_000,
      voidCount: 0,
      voidValue: 0
    })
  })

  it('splits what came in by payment method, cash after change', () => {
    expect(getSalesReport(db, today()).byPaymentMethod).toEqual([
      { method: 'Nequi', total: 50_000 },
      { method: 'Tarjeta', total: 38_000 },
      { method: 'Efectivo', total: 31_400 }
    ])
  })

  it('ranks products by quantity sold', () => {
    expect(
      getSalesReport(db, today()).topProducts.map(({ name, quantity, total }) => ({
        name,
        quantity,
        total
      }))
    ).toEqual([
      { name: 'Hamburguesa', quantity: 3, total: 96_000 },
      { name: 'Gaseosa', quantity: 2, total: 10_000 },
      { name: 'Papas', quantity: 1, total: 6_000 }
    ])
  })

  it('groups by category and by waiter', () => {
    const report = getSalesReport(db, today())
    expect(report.byCategory).toEqual([
      { category: 'Comida', quantity: 4, total: 102_000 },
      { category: 'Bebidas', quantity: 2, total: 10_000 }
    ])
    expect(
      report.byWaiter.map(({ name, salesCount, netSales, tips }) => ({
        name,
        salesCount,
        netSales,
        tips
      }))
    ).toEqual([{ name: 'Veronica', salesCount: 2, netSales: 112_000, tips: 7_400 }])
  })

  it('groups by local day and hour', () => {
    const report = getSalesReport(db, today())
    expect(report.byDay).toHaveLength(1)
    expect(report.byDay[0]).toMatchObject({ salesCount: 2, netSales: 112_000 })
    expect(report.byHour[0].hour).toBe(new Date().getHours())
  })

  it('is empty for a period without sales', () => {
    const report = getSalesReport(db, {
      from: '2020-01-01T05:00:00.000Z',
      to: '2020-01-02T05:00:00.000Z'
    })
    expect(report.summary.salesCount).toBe(0)
    expect(report.summary.averageTicket).toBe(0)
    expect(report.topProducts).toEqual([])
  })

  it('rejects inverted or too long periods', () => {
    expect(() =>
      getSalesReport(db, { from: '2026-10-02T00:00:00.000Z', to: '2026-10-01T00:00:00.000Z' })
    ).toThrow()
    expect(() =>
      getSalesReport(db, { from: '2024-01-01T00:00:00.000Z', to: '2026-01-01T00:00:00.000Z' })
    ).toThrow()
  })
})
