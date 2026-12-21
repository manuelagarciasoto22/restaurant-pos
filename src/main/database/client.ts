import { app } from 'electron'
import { readFileSync } from 'fs'
import { join } from 'path'
import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { migrateSafely } from './migrate-safely'
import * as schema from './schema'

// $client is the underlying better-sqlite3 connection (used for backups).
export type AppDatabase = BetterSQLite3Database<typeof schema> & { $client: Database.Database }

export function getDatabasePath(): string {
  return join(app.getPath('userData'), 'restaurant.db')
}

export function openDatabase(): AppDatabase {
  const sqlite = new Database(getDatabasePath())

  // WAL: safer writes if the power goes out mid-transaction.
  sqlite.pragma('journal_mode = WAL')
  // SQLite ignores foreign keys unless this is enabled on every connection.
  sqlite.pragma('foreign_keys = ON')

  return drizzle(sqlite, { schema })
}

// In development the .sql files live in the source tree; in the installed app
// electron-builder copies them to resources/migrations (see extraResources).
function getMigrationsFolder(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'migrations')
    : join(app.getAppPath(), 'src/main/database/migrations')
}

export function runMigrations(db: AppDatabase): void {
  migrateSafely(db, getMigrationsFolder())
}

// How many migrations this version of the app ships with.
export function countKnownMigrations(): number {
  const journal = JSON.parse(
    readFileSync(join(getMigrationsFolder(), 'meta', '_journal.json'), 'utf-8')
  ) as { entries: unknown[] }
  return journal.entries.length
}

// How many were already applied to this database (0 for a brand-new one).
export function countAppliedMigrations(db: AppDatabase): number {
  const sqlite = db.$client
  const exists = sqlite
    .prepare("select 1 from sqlite_master where type = 'table' and name = '__drizzle_migrations'")
    .get()
  if (!exists) return 0
  return (sqlite.prepare('select count(*) as n from __drizzle_migrations').get() as { n: number }).n
}
