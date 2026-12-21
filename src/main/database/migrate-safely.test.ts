import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AppDatabase } from './client'
import { migrateSafely } from './migrate-safely'
import * as schema from './schema'

const MIGRATIONS = 'src/main/database/migrations'
let oldFolder: string

// A copy of the migrations without the newest one: what an installed 1.1.0 has.
beforeEach(() => {
  oldFolder = mkdtempSync(join(tmpdir(), 'pos-migrations-'))
  cpSync(MIGRATIONS, oldFolder, { recursive: true })
  const journalPath = join(oldFolder, 'meta', '_journal.json')
  const journal = JSON.parse(readFileSync(journalPath, 'utf-8')) as { entries: unknown[] }
  journal.entries = journal.entries.slice(0, -1)
  writeFileSync(journalPath, JSON.stringify(journal))
})
afterEach(() => rmSync(oldFolder, { recursive: true, force: true }))

// A database like the restaurant's: an order line with an option pointing to it.
function oldDatabaseWithSales(): AppDatabase {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys = ON')
  const db = drizzle(sqlite, { schema }) as AppDatabase
  migrate(db, { migrationsFolder: oldFolder })
  const now = new Date().toISOString()
  sqlite.exec(`
    insert into roles (id, code, name) values ('admin', 'ADMIN', 'Administrador');
    insert into users (id, name, username, password_hash, role_id, is_active, created_at, updated_at)
      values ('u1', 'Ana', 'ana', 'x', 'admin', 1, '${now}', '${now}');
    insert into cash_shifts (id, opened_by, opened_at, opening_amount, status)
      values ('s1', 'u1', '${now}', 0, 'OPEN');
    insert into categories (id, name, sort_order, is_active, created_at, updated_at)
      values ('c1', 'Comida', 1, 1, '${now}', '${now}');
    insert into products (id, category_id, name, price, track_inventory, stock, is_active, created_at, updated_at)
      values ('p1', 'c1', 'Hamburguesa', 24000, 0, 0, 1, '${now}', '${now}');
    insert into modifiers (id, name, price, sort_order, is_active, created_at, updated_at)
      values ('m1', 'Extra queso', 3000, 1, 1, '${now}', '${now}');
    insert into orders (id, type, status, opened_shift_id, opened_by, opened_at, subtotal, updated_at)
      values ('o1', 'TAKEAWAY', 'OPEN', 's1', 'u1', '${now}', 27000, '${now}');
    insert into order_items (id, order_id, product_id, product_name, unit_price, quantity, line_total, added_by, added_at)
      values ('i1', 'o1', 'p1', 'Hamburguesa', 27000, 1, 27000, 'u1', '${now}');
    insert into order_item_modifiers (id, order_item_id, modifier_id, name, price)
      values ('im1', 'i1', 'm1', 'Extra queso', 3000);
  `)
  return db
}

describe('updating a database that already has sales', () => {
  it('keeps every order line and its additions, and adds the delivery fee', () => {
    const db = oldDatabaseWithSales()
    migrateSafely(db, MIGRATIONS)

    const sqlite = db.$client
    expect(sqlite.pragma('foreign_keys', { simple: true })).toBe(1)
    expect(sqlite.prepare('select id, product_id from order_items').all()).toEqual([
      { id: 'i1', product_id: 'p1' }
    ])
    expect(
      sqlite.prepare('select order_item_id, modifier_id from order_item_modifiers').all()
    ).toEqual([{ order_item_id: 'i1', modifier_id: 'm1' }])
    expect(sqlite.prepare('select delivery_fee from orders').get()).toEqual({ delivery_fee: 0 })
    expect(sqlite.pragma('foreign_key_check')).toEqual([])
  })
})

describe('paper feed before the cut (0019 to 0021)', () => {
  it('after updating, every business feeds 35 mm, whatever it had before', () => {
    const sqlite = new Database(':memory:')
    const old = drizzle(sqlite, { schema }) as AppDatabase
    // The installed 1.3.1 (up to 0019), where Los Helechos had raised it to 150 mm.
    const journalPath = join(oldFolder, 'meta', '_journal.json')
    const journal = JSON.parse(readFileSync(journalPath, 'utf-8')) as { entries: { tag: string }[] }
    journal.entries = journal.entries.filter((entry) => !/^00(20|21)/.test(entry.tag))
    writeFileSync(journalPath, JSON.stringify(journal))
    migrate(old, { migrationsFolder: oldFolder })
    sqlite
      .prepare(
        "insert into business_settings (id, name, printer_name, receipt_extra_mm, created_at, updated_at) values ('default', 'Los Helechos', 'Digital POS E200i', 150, 'x', 'x')"
      )
      .run()

    migrateSafely(old, MIGRATIONS)
    expect(sqlite.prepare('select receipt_extra_mm from business_settings').get()).toEqual({
      receipt_extra_mm: 35
    })
  })
})

describe('print mode (0022)', () => {
  it('thermal printers print directly; PDF and other virtual printers through Windows', () => {
    for (const [printer, expected] of [
      ['Digital POS E200i', 'escpos'],
      ['Microsoft Print to PDF', 'driver'],
      ['OneNote (Desktop)', 'driver'],
      [null, 'escpos']
    ] as const) {
      const sqlite = new Database(':memory:')
      const old = drizzle(sqlite, { schema }) as AppDatabase
      const journalPath = join(oldFolder, 'meta', '_journal.json')
      const journal = JSON.parse(readFileSync(journalPath, 'utf-8')) as {
        entries: { tag: string }[]
      }
      journal.entries = journal.entries.filter((entry) => !entry.tag.startsWith('0022'))
      writeFileSync(journalPath, JSON.stringify(journal))
      migrate(old, { migrationsFolder: oldFolder })
      sqlite
        .prepare(
          "insert into business_settings (id, name, printer_name, created_at, updated_at) values ('default', 'X', ?, 'x', 'x')"
        )
        .run(printer)
      migrateSafely(old, MIGRATIONS)
      expect(sqlite.prepare('select print_mode from business_settings').get()).toEqual({
        print_mode: expected
      })
    }
  })
})
