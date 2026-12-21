import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AppDatabase } from '../database/client'
import * as schema from '../database/schema'
import { seedDatabase } from '../database/seed'
import { findProductById } from '../repositories/products.repository'
import { login, logout, setupAdmin } from './auth.service'
import { chargeOrder } from './billing.service'
import { closeShift, getShiftSummary, openShift } from './cash.service'
import { createCategory } from './categories.service'
import { recordMovement } from './inventory.service'
import { addItem, createOrder, getOrderDetail } from './orders.service'
import { createProduct } from './products.service'
import { getSalesReport } from './reports.service'
import { createUser } from './users.service'
import { voidSale } from './void.service'

let db: AppDatabase
let soda: string
let saleId: string

const ADMIN_PASSWORD = 'helechos123'
const today = (): { from: string; to: string } => {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start)
  end.setDate(end.getDate() + 1)
  return { from: start.toISOString(), to: end.toISOString() }
}
const asAdmin = { username: null, password: ADMIN_PASSWORD }
const voidInput = (overrides: object = {}): object => ({
  reason: 'Método de pago equivocado',
  restock: true,
  reopen: false,
  authorizer: asAdmin,
  ...overrides
})

beforeEach(async () => {
  db = drizzle(new Database(':memory:'), { schema }) as AppDatabase
  migrate(db, { migrationsFolder: 'src/main/database/migrations' })
  seedDatabase(db)
  await setupAdmin(db, { name: 'Veronica', username: 'veronica', password: ADMIN_PASSWORD })
  const drinks = createCategory(db, { name: 'Bebidas' })
  soda = createProduct(db, {
    categoryId: drinks.id,
    name: 'Gaseosa',
    description: null,
    price: 4_000,
    cost: null,
    sku: null,
    trackInventory: true,
    minStock: null
  }).id
  recordMovement(db, { productId: soda, kind: 'COUNT', quantity: 10, reason: null })
  await openShift(db, { openingAmount: 100_000, password: ADMIN_PASSWORD })

  // A sale of 3 sodas (12.000): 5.000 by Nequi and a 20.000 bill (7.000 in cash).
  saleId = createOrder(db, { type: 'COUNTER', tableId: null, label: 'Juan' }).id
  addItem(db, saleId, { productId: soda, quantity: 3 })
  chargeOrder(db, saleId, {
    includeTip: false,
    tenders: [
      { methodId: 'nequi', amount: 5_000 },
      { methodId: 'cash', amount: 20_000 }
    ]
  })
})

describe('voiding a sale', () => {
  it('keeps the sale, marks it voided and refunds every payment in this shift', async () => {
    expect(getShiftSummary(db).expectedCash).toBe(107_000)

    const { voided } = await voidSale(db, saleId, voidInput())
    expect(voided).toMatchObject({
      status: 'VOIDED',
      receiptNumber: 1,
      voidReason: 'Método de pago equivocado',
      voidedByName: 'Veronica'
    })
    expect(voided.payments.map((p) => [p.methodName, p.amount])).toEqual([
      ['Nequi', 5_000],
      ['Efectivo', 7_000],
      ['Nequi', -5_000],
      ['Efectivo', -7_000]
    ])

    const summary = getShiftSummary(db)
    expect(summary.expectedCash).toBe(100_000) // the 7.000 in cash went back
    expect(summary.refunds).toBe(12_000)
  })

  it('gives the products back to stock, or not', async () => {
    expect(findProductById(db, soda)!.stock).toBe(7)
    await voidSale(db, saleId, voidInput({ restock: true }))
    expect(findProductById(db, soda)!.stock).toBe(10)
  })

  it('can leave the stock alone when the food was already consumed', async () => {
    await voidSale(db, saleId, voidInput({ restock: false }))
    expect(findProductById(db, soda)!.stock).toBe(7)
  })

  it('can reopen the bill with the same products to charge it again', async () => {
    const { reopenedOrderId } = await voidSale(db, saleId, voidInput({ reopen: true }))
    const reopened = getOrderDetail(db, reopenedOrderId!)
    expect(reopened).toMatchObject({ status: 'OPEN', label: 'Juan', subtotal: 12_000 })
    expect(reopened.items.map((i) => [i.productName, i.quantity, i.unitPrice])).toEqual([
      ['Gaseosa', 3, 4_000]
    ])

    const paid = chargeOrder(db, reopenedOrderId!, {
      includeTip: false,
      tenders: [{ methodId: 'card', amount: 12_000 }]
    })
    expect(paid.receiptNumber).toBe(2)
  })

  it('leaves the sales report and shows it as a void', async () => {
    await voidSale(db, saleId, voidInput())
    expect(getSalesReport(db, today()).summary).toMatchObject({
      salesCount: 0,
      netSales: 0,
      voidCount: 1,
      voidValue: 12_000
    })
  })

  it('cannot be voided twice, and needs a reason', async () => {
    await expect(voidSale(db, saleId, voidInput({ reason: '  ' }))).rejects.toThrow('motivo')
    await voidSale(db, saleId, voidInput())
    await expect(voidSale(db, saleId, voidInput())).rejects.toThrow('ya fue anulada')
  })

  it('only voids charged sales', async () => {
    const open = createOrder(db, { type: 'COUNTER', tableId: null, label: null }).id
    await expect(voidSale(db, open, voidInput())).rejects.toThrow('Solo se anulan')
  })

  it('needs an open shift to give the money back', async () => {
    await closeShift(db, { countedCash: 107_000, password: ADMIN_PASSWORD })
    await expect(voidSale(db, saleId, voidInput())).rejects.toThrow('caja está cerrada')
  })
})

describe('authorization', () => {
  beforeEach(async () => {
    await createUser(db, {
      name: 'Carlos',
      username: 'carlos',
      roleId: 'cashier',
      password: 'cajero1'
    })
    logout()
    await login(db, { username: 'carlos', password: 'cajero1' })
  })

  it('a cashier cannot authorize it with their own password', async () => {
    await expect(
      voidSale(db, saleId, voidInput({ authorizer: { username: null, password: 'cajero1' } }))
    ).rejects.toThrow('no puede autorizar')
  })

  it('a cashier can void it with an administrator password', async () => {
    const { voided } = await voidSale(
      db,
      saleId,
      voidInput({ authorizer: { username: 'veronica', password: ADMIN_PASSWORD } })
    )
    expect(voided).toMatchObject({ status: 'VOIDED', voidedByName: 'Carlos' })
  })

  it('a wrong password is rejected and nothing changes', async () => {
    await expect(
      voidSale(db, saleId, voidInput({ authorizer: { username: 'veronica', password: 'mal' } }))
    ).rejects.toThrow('incorrectos')
    expect(getOrderDetail(db, saleId).status).toBe('PAID')
    expect(findProductById(db, soda)!.stock).toBe(7)
  })
})
