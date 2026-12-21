import { z } from 'zod'
import { recordMovementSchema } from '@shared/schemas/inventory.schema'
import type { InventoryItem, InventoryMovement, OrderItem } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import { applyMovement, countMovements, findMovements } from '../repositories/inventory.repository'
import { findAllProducts, findProductById } from '../repositories/products.repository'
import { requireSession } from '../security/session'

const idSchema = z.string().min(1)

export function listInventory(db: AppDatabase): InventoryItem[] {
  return findAllProducts(db)
    .filter((product) => product.trackInventory)
    .map((product) => ({ ...product, counted: countMovements(db, product.id) > 0 }))
}

export function listMovements(db: AppDatabase, productId: unknown): InventoryMovement[] {
  return findMovements(db, idSchema.parse(productId), 100)
}

// Purchases, waste, returns and physical counts entered by hand.
export function recordMovement(db: AppDatabase, input: unknown): InventoryItem {
  const user = requireSession()
  const { productId, kind, quantity, reason } = recordMovementSchema.parse(input)

  const product = findProductById(db, productId)
  if (!product) throw new AppError('El producto no existe')
  if (!product.trackInventory) {
    throw new AppError(`"${product.name}" no controla inventario. Actívalo en el producto.`)
  }

  db.transaction(() => {
    if (kind === 'COUNT') {
      // The user says how many there really are; the movement is the difference.
      // The first count of a product is its initial stock.
      const isFirst = countMovements(db, product.id) === 0
      const difference = quantity - product.stock
      if (difference === 0 && !isFirst) return
      if (!isFirst && reason === null) {
        throw new AppError('Escribe el motivo del ajuste (por ejemplo, "conteo del lunes")')
      }
      applyMovement(db, {
        productId: product.id,
        type: isFirst ? 'INITIAL' : 'ADJUSTMENT',
        quantity: difference,
        reason,
        orderId: null,
        userId: user.id
      })
      return
    }

    applyMovement(db, {
      productId: product.id,
      type: kind,
      quantity: kind === 'WASTE' ? -quantity : quantity,
      reason,
      orderId: null,
      userId: user.id
    })
  })

  const updated = listInventory(db).find((item) => item.id === product.id)
  if (!updated) throw new Error(`product ${product.id} vanished`)
  return updated
}

// RN-27: called by chargeOrder, inside its transaction, so a charged bill and its
// stock discount are saved together. RN-29: stock may go below zero.
export function discountSoldItems(
  db: AppDatabase,
  orderId: string,
  items: OrderItem[],
  userId: string
): void {
  // The same product can be on several lines (e.g. two prices, RN-17).
  const quantities = new Map<string, number>()
  for (const item of items) {
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity)
  }

  for (const [productId, quantity] of quantities) {
    const product = findProductById(db, productId)
    if (!product?.trackInventory) continue
    applyMovement(db, {
      productId,
      type: 'SALE',
      quantity: -quantity,
      reason: null,
      orderId,
      userId
    })
  }
}
