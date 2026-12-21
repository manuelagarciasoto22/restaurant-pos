import { randomUUID } from 'crypto'
import { z } from 'zod'
import { discountAmountFor } from '@shared/billing'
import { moveItemsSchema, moveOrderSchema } from '@shared/schemas/order.schema'
import type { Order, OrderDetail } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import { replaceItemModifiers } from '../repositories/modifiers.repository'
import {
  findActiveItems,
  findOrderById,
  insertOrder,
  insertOrderItem,
  sumActiveItems,
  updateOrder,
  updateOrderItem
} from '../repositories/orders.repository'
import { findTableById } from '../repositories/tables.repository'
import { requireSession } from '../security/session'
import { recordAudit } from './audit.service'
import { requireShiftForSales } from './cash.service'
import { getOrderDetail } from './orders.service'

const idSchema = z.string().min(1)

// Fase C: the customers change table. The bill keeps everything (products,
// discount, name); only its table changes. A table may hold several bills.
export function moveOrderToTable(db: AppDatabase, orderId: unknown, input: unknown): OrderDetail {
  requireSession()
  const order = getOpenOrder(db, idSchema.parse(orderId))
  const { tableId } = moveOrderSchema.parse(input)
  if (order.type !== 'DINE_IN') throw new AppError('Solo las cuentas de mesa se cambian de mesa')
  if (order.tableId === tableId) return getOrderDetail(db, order.id)

  const table = findTableById(db, tableId)
  if (!table?.isActive) throw new AppError('La mesa no existe o está inactiva')

  db.transaction(() => {
    updateOrder(db, order.id, { tableId, updatedAt: new Date().toISOString() })
    recordAudit(db, {
      action: 'ORDER_MOVED',
      entity: 'order',
      entityId: order.id,
      before: { table: order.tableName },
      after: { table: table.name }
    })
  })
  return getOrderDetail(db, order.id)
}

// Fase C: split or join bills by moving products between them.
//  - To a new bill: it is created on the same table (or with the same counter or
//    takeaway type) so each part is charged on its own. At least one product
//    must stay; moving everything is just changing the table.
//  - To an existing open bill: the products are added there. If nothing is left
//    in this bill, the two were joined: it closes as CANCELLED with mergedInto
//    set, which reports do not count as a cancellation.
// A line moved whole keeps its options and notes; part of a line becomes a new
// line with the same price, options and notes. Prices never change (RN-17).
export function moveItems(
  db: AppDatabase,
  orderId: unknown,
  input: unknown
): { source: OrderDetail; target: OrderDetail } {
  const user = requireSession()
  const source = getOpenOrder(db, idSchema.parse(orderId))
  const { items: requested, target } = moveItemsSchema.parse(input)
  const shift = requireShiftForSales(db)

  if (new Set(requested.map((r) => r.itemId)).size !== requested.length) {
    throw new AppError('Un producto aparece dos veces')
  }
  const sourceItems = new Map(findActiveItems(db, source.id).map((item) => [item.id, item]))
  const moves = requested.map(({ itemId, quantity }) => {
    const item = sourceItems.get(itemId)
    if (!item) throw new AppError('Ese producto ya no está en la cuenta')
    if (quantity > item.quantity) {
      throw new AppError(`Solo hay ${item.quantity} de "${item.productName}" en la cuenta`)
    }
    return { item, quantity }
  })

  const unitsInSource = [...sourceItems.values()].reduce((sum, item) => sum + item.quantity, 0)
  const unitsMoved = moves.reduce((sum, move) => sum + move.quantity, 0)
  const emptiesSource = unitsMoved === unitsInSource

  let targetOrder: Order | null = null
  if (target.kind === 'existing') {
    if (target.orderId === source.id) throw new AppError('Escoge otra cuenta')
    targetOrder = getOpenOrder(db, target.orderId)
  } else if (emptiesSource) {
    throw new AppError('Deja al menos un producto en esta cuenta, o usa "Cambiar de mesa"')
  }

  const now = new Date().toISOString()
  const targetId = targetOrder?.id ?? randomUUID()

  db.transaction(() => {
    if (!targetOrder) {
      insertOrder(db, {
        id: targetId,
        type: source.type,
        status: 'OPEN',
        tableId: source.tableId,
        label: target.kind === 'new' ? target.label : null,
        openedShiftId: shift.id,
        openedBy: user.id,
        openedAt: now,
        updatedAt: now
      })
    }

    for (const { item, quantity } of moves) {
      if (quantity === item.quantity) {
        updateOrderItem(db, item.id, { orderId: targetId })
        continue
      }
      const remaining = item.quantity - quantity
      updateOrderItem(db, item.id, { quantity: remaining, lineTotal: remaining * item.unitPrice })
      const newItemId = randomUUID()
      insertOrderItem(db, {
        id: newItemId,
        orderId: targetId,
        productId: item.productId,
        productName: item.productName,
        unitPrice: item.unitPrice,
        quantity,
        lineTotal: quantity * item.unitPrice,
        notes: item.notes,
        addedBy: user.id,
        addedAt: now
      })
      replaceItemModifiers(db, newItemId, item.modifiers, randomUUID)
    }

    refreshSubtotal(db, source.id, now)
    refreshSubtotal(db, targetId, now)

    if (emptiesSource) {
      updateOrder(db, source.id, {
        status: 'CANCELLED',
        cancelledBy: user.id,
        cancelledAt: now,
        mergedInto: targetId,
        updatedAt: now
      })
    }

    recordAudit(db, {
      action: emptiesSource ? 'ORDERS_MERGED' : 'ITEMS_MOVED',
      entity: 'order',
      entityId: source.id,
      before: { from: describe(source) },
      after: {
        to: targetOrder ? describe(targetOrder) : 'cuenta nueva',
        targetId,
        items: moves.map(({ item, quantity }) => ({ product: item.productName, quantity }))
      }
    })
  })

  return { source: getOrderDetail(db, source.id), target: getOrderDetail(db, targetId) }
}

// Same rule as in orders.service: a percentage discount follows the new subtotal
// and a fixed amount is capped by it.
function refreshSubtotal(db: AppDatabase, orderId: string, now: string): void {
  const order = findOrderById(db, orderId)
  if (!order) return
  const subtotal = sumActiveItems(db, orderId)
  updateOrder(db, orderId, {
    subtotal,
    discountAmount: discountAmountFor(subtotal, order.discountType, order.discountValue),
    updatedAt: now
  })
}

function describe(order: Order): string {
  return [order.tableName, order.label].filter(Boolean).join(' · ') || order.type
}

function getOpenOrder(db: AppDatabase, id: string): Order {
  const order = findOrderById(db, id)
  if (!order) throw new AppError('La cuenta no existe')
  if (order.status !== 'OPEN') throw new AppError('Esa cuenta ya no está abierta')
  return order
}
