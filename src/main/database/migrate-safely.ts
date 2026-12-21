import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import type Database from 'better-sqlite3'

type MigratableDatabase = BetterSQLite3Database<Record<string, unknown>> & {
  $client: Database.Database
}

// Some migrations rebuild a table (SQLite cannot change a column in place): they
// create a copy, move the rows and drop the old table. With foreign keys enforced,
// dropping a table that other rows point to fails, and SQLite ignores
// "PRAGMA foreign_keys" inside the migration's transaction. So foreign keys are
// turned off around the migrations, then every relation is checked before they
// are turned back on. If something is broken the app refuses to start (and the
// pre-update backup is still there).
export function migrateSafely(db: MigratableDatabase, migrationsFolder: string): void {
  const sqlite = db.$client
  sqlite.pragma('foreign_keys = OFF')
  try {
    migrate(db, { migrationsFolder })
    const problems = sqlite.pragma('foreign_key_check') as unknown[]
    if (problems.length > 0) {
      throw new Error(`Database relations are broken after migrating (${problems.length} rows)`)
    }
  } finally {
    sqlite.pragma('foreign_keys = ON')
  }
}
