import { randomUUID } from 'crypto'
import { count, desc, eq, sql } from 'drizzle-orm'
import type { InventoryMovement, InventoryMovementType } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { inventoryMovements, orders, products, users } from '../database/schema'

type NewMovement = {
  productId: string
  type: InventoryMovementType
  quantity: number
  reason: string | null
  orderId: string | null
  userId: string
}

// The only way stock changes: insert the movement and update the cached stock
// together. Must run inside a transaction (the callers open it).
export function applyMovement(db: AppDatabase, movement: NewMovement): number {
  db.update(products)
    .set({ stock: sql`${products.stock} + ${movement.quantity}` })
    .where(eq(products.id, movement.productId))
    .run()
  const stockAfter = db
    .select({ stock: products.stock })
    .from(products)
    .where(eq(products.id, movement.productId))
    .get()!.stock

  db.insert(inventoryMovements)
    .values({
      id: randomUUID(),
      productId: movement.productId,
      type: movement.type,
      quantity: movement.quantity,
      stockAfter,
      reason: movement.reason,
      orderId: movement.orderId,
      createdBy: movement.userId,
      createdAt: new Date().toISOString()
    })
    .run()
  return stockAfter
}

export function countMovements(db: AppDatabase, productId: string): number {
  return (
    db
      .select({ value: count() })
      .from(inventoryMovements)
      .where(eq(inventoryMovements.productId, productId))
      .get()?.value ?? 0
  )
}

export function findMovements(
  db: AppDatabase,
  productId: string,
  limit: number
): InventoryMovement[] {
  return db
    .select({
      id: inventoryMovements.id,
      type: inventoryMovements.type,
      quantity: inventoryMovements.quantity,
      stockAfter: inventoryMovements.stockAfter,
      reason: inventoryMovements.reason,
      receiptNumber: orders.receiptNumber,
      createdByName: users.name,
      createdAt: inventoryMovements.createdAt
    })
    .from(inventoryMovements)
    .innerJoin(users, eq(inventoryMovements.createdBy, users.id))
    .leftJoin(orders, eq(inventoryMovements.orderId, orders.id))
    .where(eq(inventoryMovements.productId, productId))
    .orderBy(desc(inventoryMovements.createdAt), desc(sql`${inventoryMovements}.rowid`))
    .limit(limit)
    .all()
}

// The real stock, recomputed from the movements: used to check the cached copy.
export function sumMovements(db: AppDatabase, productId: string): number {
  return (
    db
      .select({ value: sql<number>`coalesce(sum(${inventoryMovements.quantity}), 0)` })
      .from(inventoryMovements)
      .where(eq(inventoryMovements.productId, productId))
      .get()?.value ?? 0
  )
}

// What a charged bill took out of stock, per product (to give it back on a void).
export function findSoldQuantitiesForOrder(
  db: AppDatabase,
  orderId: string
): { productId: string; quantity: number }[] {
  return db
    .select({
      productId: inventoryMovements.productId,
      quantity: sql<number>`-sum(${inventoryMovements.quantity})`
    })
    .from(inventoryMovements)
    .where(sql`${inventoryMovements.orderId} = ${orderId} and ${inventoryMovements.type} = 'SALE'`)
    .groupBy(inventoryMovements.productId)
    .all()
}
