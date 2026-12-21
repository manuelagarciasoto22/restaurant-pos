import { and, asc, eq, max, ne, sql } from 'drizzle-orm'
import type { DiningTable } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { diningTables } from '../database/schema'

export function findAllTables(db: AppDatabase): DiningTable[] {
  return db.select().from(diningTables).orderBy(asc(diningTables.sortOrder)).all()
}

export function findTableById(db: AppDatabase, id: string): DiningTable | undefined {
  return db.select().from(diningTables).where(eq(diningTables.id, id)).get()
}

// Case-insensitive, ignoring the table being edited.
export function existsTableWithName(db: AppDatabase, name: string, exceptId = ''): boolean {
  const row = db
    .select({ id: diningTables.id })
    .from(diningTables)
    .where(and(sql`lower(${diningTables.name}) = lower(${name})`, ne(diningTables.id, exceptId)))
    .get()
  return row !== undefined
}

export function getNextTableSortOrder(db: AppDatabase): number {
  const row = db
    .select({ value: max(diningTables.sortOrder) })
    .from(diningTables)
    .get()
  return (row?.value ?? 0) + 1
}

export function insertTable(db: AppDatabase, table: DiningTable): void {
  db.insert(diningTables).values(table).run()
}

export function updateTable(
  db: AppDatabase,
  id: string,
  changes: Partial<Pick<DiningTable, 'name' | 'capacity' | 'zone' | 'isActive' | 'updatedAt'>>
): void {
  db.update(diningTables).set(changes).where(eq(diningTables.id, id)).run()
}

export function deleteTable(db: AppDatabase, id: string): void {
  db.delete(diningTables).where(eq(diningTables.id, id)).run()
}
