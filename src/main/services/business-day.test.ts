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
import { addItem, createOrder } from './orders.service'
import { createProduct } from './products.service'
import { getSalesReport } from './reports.service'
import { editBusiness, getBusiness } from './settings.service'

let db: AppDatabase
let beer: string
const info = {
  name: 'Los Helechos',
  nit: null,
  phone: null,
  address: null,
  taxEnabled: false,
  taxRateBp: 1900,
  tipEnabled: true,
  tipRateBp: 1000
}

beforeEach(async () => {
  db = drizzle(new Database(':memory:'), { schema }) as AppDatabase
  migrate(db, { migrationsFolder: 'src/main/database/migrations' })
  seedDatabase(db)
  await setupAdmin(db, { name: 'Vero', username: 'vero', password: 'helechos123' })
  await openShift(db, { openingAmount: 0, password: 'helechos123' })
  const drinks = createCategory(db, { name: 'Bebidas' }).id
  beer = createProduct(db, {
    categoryId: drinks,
    name: 'Cerveza',
    description: null,
    price: 6_000,
    cost: null,
    sku: null,
    trackInventory: false,
    minStock: null
  }).id
})

// Charges a beer and moves its payment time to a given local moment.
function saleAt(local: Date): void {
  const id = createOrder(db, { type: 'COUNTER', tableId: null, label: null }).id
  addItem(db, id, { productId: beer })
  chargeOrder(db, id, { includeTip: false, tenders: [{ methodId: 'cash', amount: 6_000 }] })
  db.$client.prepare('update orders set paid_at = ? where id = ?').run(local.toISOString(), id)
}

describe('working day of a bar', () => {
  it('defaults to tables on and a day that ends at midnight', () => {
    expect(getBusiness(db)).toMatchObject({ useTables: true, dayEndHour: 0 })
  })

  it('with the day ending at 6 a.m., a sale at 12:30 a.m. belongs to the day before', () => {
    editBusiness(db, { ...info, useTables: false, dayEndHour: 6 })
    expect(getBusiness(db)).toMatchObject({ useTables: false, dayEndHour: 6 })

    saleAt(new Date(2026, 9, 28, 22, 0)) // Wednesday 10 p.m.
    saleAt(new Date(2026, 9, 29, 0, 30)) // Thursday 12:30 a.m., same night
    saleAt(new Date(2026, 9, 29, 19, 0)) // Thursday 7 p.m.

    const report = getSalesReport(db, {
      from: new Date(2026, 9, 28, 6).toISOString(),
      to: new Date(2026, 9, 30, 6).toISOString()
    })
    expect(report.byDay.map((d) => [d.day, d.salesCount])).toEqual([
      ['2026-10-28', 2],
      ['2026-10-29', 1]
    ])
  })

  it('the hour must be between 0 and 12', () => {
    expect(() => editBusiness(db, { ...info, dayEndHour: 13 })).toThrow()
  })
})
