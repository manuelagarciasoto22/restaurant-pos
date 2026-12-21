import { asc, eq, max, sql } from 'drizzle-orm'
import type { Category } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { categories } from '../database/schema'

export function findAllCategories(db: AppDatabase): Category[] {
  return db.select().from(categories).orderBy(asc(categories.sortOrder)).all()
}

export function findCategoryById(db: AppDatabase, id: string): Category | undefined {
  return db.select().from(categories).where(eq(categories.id, id)).get()
}

// Case-insensitive: "Bebidas" and "bebidas" count as the same name.
export function findCategoryByName(db: AppDatabase, name: string): Category | undefined {
  return db
    .select()
    .from(categories)
    .where(sql`lower(${categories.name}) = lower(${name})`)
    .get()
}

export function getNextCategorySortOrder(db: AppDatabase): number {
  const row = db
    .select({ value: max(categories.sortOrder) })
    .from(categories)
    .get()
  return (row?.value ?? 0) + 1
}

export function insertCategory(db: AppDatabase, category: Category): void {
  db.insert(categories).values(category).run()
}

export function updateCategory(
  db: AppDatabase,
  id: string,
  changes: Partial<Pick<Category, 'name' | 'isActive' | 'updatedAt'>>
): void {
  db.update(categories).set(changes).where(eq(categories.id, id)).run()
}
