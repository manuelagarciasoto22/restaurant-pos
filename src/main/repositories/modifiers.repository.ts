import { and, asc, eq, inArray, max, ne, sql } from 'drizzle-orm'
import type { Modifier, OrderItemModifier } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { categoryModifiers, modifiers, orderItemModifiers } from '../database/schema'

type ModifierRow = typeof modifiers.$inferInsert

export function findAllModifiers(db: AppDatabase): Modifier[] {
  const rows = db.select().from(modifiers).orderBy(asc(modifiers.sortOrder)).all()
  const links = db.select().from(categoryModifiers).all()
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    price: row.price,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    categoryIds: links.filter((link) => link.modifierId === row.id).map((link) => link.categoryId)
  }))
}

export function findModifierById(db: AppDatabase, id: string): Modifier | undefined {
  return findAllModifiers(db).find((modifier) => modifier.id === id)
}

// Case-insensitive, ignoring the option being edited.
export function existsModifierWithName(db: AppDatabase, name: string, exceptId = ''): boolean {
  const row = db
    .select({ id: modifiers.id })
    .from(modifiers)
    .where(and(sql`lower(${modifiers.name}) = lower(${name})`, ne(modifiers.id, exceptId)))
    .get()
  return row !== undefined
}

export function getNextModifierSortOrder(db: AppDatabase): number {
  const row = db
    .select({ value: max(modifiers.sortOrder) })
    .from(modifiers)
    .get()
  return (row?.value ?? 0) + 1
}

export function insertModifier(db: AppDatabase, modifier: ModifierRow): void {
  db.insert(modifiers).values(modifier).run()
}

export function updateModifier(db: AppDatabase, id: string, changes: Partial<ModifierRow>): void {
  db.update(modifiers).set(changes).where(eq(modifiers.id, id)).run()
}

// Replaces the categories linked to an option (call inside a transaction).
export function setModifierCategories(
  db: AppDatabase,
  modifierId: string,
  categoryIds: string[]
): void {
  db.delete(categoryModifiers).where(eq(categoryModifiers.modifierId, modifierId)).run()
  for (const categoryId of new Set(categoryIds)) {
    db.insert(categoryModifiers).values({ categoryId, modifierId }).run()
  }
}

// --- Options chosen on order lines ---

export function findItemModifiers(
  db: AppDatabase,
  orderItemIds: string[]
): Map<string, OrderItemModifier[]> {
  const result = new Map<string, OrderItemModifier[]>()
  if (orderItemIds.length === 0) return result
  const rows = db
    .select()
    .from(orderItemModifiers)
    .where(inArray(orderItemModifiers.orderItemId, orderItemIds))
    .orderBy(asc(sql`rowid`))
    .all()
  for (const row of rows) {
    const list = result.get(row.orderItemId) ?? []
    list.push({ modifierId: row.modifierId, name: row.name, price: row.price })
    result.set(row.orderItemId, list)
  }
  return result
}

// Replaces the options of one order line with copies of the current ones (RN-17).
export function replaceItemModifiers(
  db: AppDatabase,
  orderItemId: string,
  chosen: OrderItemModifier[],
  newId: () => string
): void {
  db.delete(orderItemModifiers).where(eq(orderItemModifiers.orderItemId, orderItemId)).run()
  for (const modifier of chosen) {
    db.insert(orderItemModifiers)
      .values({ id: newId(), orderItemId, ...modifier })
      .run()
  }
}
