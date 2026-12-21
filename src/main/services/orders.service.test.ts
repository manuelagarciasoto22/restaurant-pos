import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { beforeEach, describe, expect, it } from 'vitest'
import { orderTitle } from '@shared/labels'
import type { AppDatabase } from '../database/client'
import * as schema from '../database/schema'
import { seedDatabase } from '../database/seed'
import { setupAdmin } from './auth.service'
import { openShift } from './cash.service'
import { cancelOrder, createOrder, setOrderLabel } from './orders.service'

let db: AppDatabase

beforeEach(async () => {
  db = drizzle(new Database(':memory:'), { schema }) as AppDatabase
  migrate(db, { migrationsFolder: 'src/main/database/migrations' })
  seedDatabase(db)
  await setupAdmin(db, { name: 'Veronica', username: 'veronica', password: 'helechos123' })
  await openShift(db, { openingAmount: 0, password: 'helechos123' })
})

describe('order names', () => {
  it('a takeaway order can be created with the customer name', () => {
    const order = createOrder(db, { type: 'TAKEAWAY', tableId: null, label: '  Juan ' })
    expect(order.label).toBe('Juan')
    expect(orderTitle(order)).toBe('Recoger · Juan')
  })

  it('the name can be added, changed and removed later', () => {
    const order = createOrder(db, { type: 'COUNTER', tableId: null, label: null })
    expect(orderTitle(order)).toBe('Comer en el lugar')

    expect(setOrderLabel(db, order.id, 'Carlos').label).toBe('Carlos')
    expect(setOrderLabel(db, order.id, 'Carlos Ruiz').label).toBe('Carlos Ruiz')
    expect(setOrderLabel(db, order.id, '   ').label).toBeNull()
  })

  it('rejects names that are too long and bills that are no longer open', () => {
    const order = createOrder(db, { type: 'TAKEAWAY', tableId: null, label: null })
    expect(() => setOrderLabel(db, order.id, 'x'.repeat(31))).toThrow('Máximo 30')

    cancelOrder(db, order.id)
    expect(() => setOrderLabel(db, order.id, 'Juan')).toThrow('cancelada')
  })
})
