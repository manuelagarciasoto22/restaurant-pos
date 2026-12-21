import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AppDatabase } from '../database/client'
import * as schema from '../database/schema'
import { seedDatabase } from '../database/seed'
import { setupAdmin } from './auth.service'
import { openShift } from './cash.service'
import { cancelOrder, createOrder } from './orders.service'
import { createTable, listTables, removeTable } from './tables.service'

let db: AppDatabase

beforeEach(async () => {
  db = drizzle(new Database(':memory:'), { schema }) as AppDatabase
  migrate(db, { migrationsFolder: 'src/main/database/migrations' })
  seedDatabase(db)
  await setupAdmin(db, { name: 'Veronica', username: 'veronica', password: 'helechos123' })
  await openShift(db, { openingAmount: 0, password: 'helechos123' })
})

const openOrderOn = (tableId: string): string =>
  createOrder(db, { type: 'DINE_IN', tableId, label: null }).id

describe('removeTable', () => {
  it('deletes a table that was never used', () => {
    const table = createTable(db, { name: 'Mesa por error', capacity: null })
    expect(removeTable(db, table.id).result).toBe('deleted')
    expect(listTables(db)).toEqual([])
  })

  it('only hides a table with past bills, so they keep their table name', () => {
    const table = createTable(db, { name: 'Mesa 7', capacity: 4 })
    cancelOrder(db, openOrderOn(table.id))

    expect(removeTable(db, table.id).result).toBe('deactivated')
    expect(listTables(db)).toMatchObject([{ name: 'Mesa 7', isActive: false }])
  })

  it('refuses a table with an open bill', () => {
    const table = createTable(db, { name: 'Mesa 2', capacity: 4 })
    openOrderOn(table.id)
    expect(() => removeTable(db, table.id)).toThrow('cuentas abiertas')
    expect(listTables(db)).toHaveLength(1)
  })
})
