import { randomUUID } from 'crypto'
import { z } from 'zod'
import { discountAmountFor } from '@shared/billing'
import {
  addItemSchema,
  createOrderSchema,
  deliveryFeeSchema,
  discountInputSchema,
  itemNotesSchema,
  orderLabelSchema,
  orderTypeChangeSchema,
  itemQuantitySchema
} from '@shared/schemas/order.schema'
import { itemModifiersSchema } from '@shared/schemas/modifier.schema'
import type {
  OpenOrderSummary,
  Order,
  OrderDetail,
  OrderItem,
  OrderItemModifier
} from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import { findCategoryById } from '../repositories/categories.repository'
import {
  findActiveItemById,
  findActiveItems,
  findMergeableItem,
  findOpenOrders,
  findOrderById,
  insertOrder,
  insertOrderItem,
  sumActiveItems,
  updateOrder,
  updateOrderItem
} from '../repositories/orders.repository'
import { findPaymentsByOrder } from '../repositories/payments.repository'
import { findAllModifiers, replaceItemModifiers } from '../repositories/modifiers.repository'
import { findProductById } from '../repositories/products.repository'
import { findTableById } from '../repositories/tables.repository'
import { requirePermission, requireSession } from '../security/session'
import { recordAudit } from './audit.service'
import { getBusiness } from './settings.service'
import { requireShiftForSales } from './cash.service'

const idSchema = z.string().min(1)

// Every change below touches several rows (the line, the order total, the audit
// log), so each one runs inside db.transaction(): all of it is saved, or none.
// better-sqlite3 is synchronous with a single connection, so the repository calls
// made with `db` inside the callback are part of that transaction.

export function listOpenOrders(db: AppDatabase): OpenOrderSummary[] {
  return findOpenOrders(db)
}

export function getOrderDetail(db: AppDatabase, id: unknown): OrderDetail {
  const order = getExistingOrder(db, idSchema.parse(id))
  return {
    ...order,
    items: findActiveItems(db, order.id),
    payments: findPaymentsByOrder(db, order.id)
  }
}

// CU-02: open a new bill on a table or without one.
export function createOrder(db: AppDatabase, input: unknown): Order {
  const user = requireSession()
  const data = createOrderSchema.parse(input)
  const shift = requireShiftForSales(db) // RN-01

  if (data.tableId) {
    const table = findTableById(db, data.tableId)
    if (!table || !table.isActive) throw new AppError('La mesa no existe o está inactiva')
  }

  const now = new Date().toISOString()
  const id = randomUUID()
  insertOrder(db, {
    id,
    type: data.type,
    status: 'OPEN',
    tableId: data.tableId,
    label: data.label,
    openedShiftId: shift.id,
    openedBy: user.id,
    openedAt: now,
    updatedAt: now
  })
  return getExistingOrder(db, id)
}

// CU-02 / CU-03: add a product. The line copies the product's current name and
// price (RN-17); inventory is not touched until the bill is charged (RN-27).
export function addItem(db: AppDatabase, orderId: unknown, input: unknown): OrderDetail {
  const user = requireSession()
  const order = getOpenOrder(db, idSchema.parse(orderId))
  const { productId, quantity } = addItemSchema.parse(input)
  requireShiftForSales(db) // RN-01

  const product = findProductById(db, productId)
  if (!product || !product.isActive) throw new AppError('El producto no existe o está inactivo')
  const category = findCategoryById(db, product.categoryId)
  if (!category?.isActive) throw new AppError(`La categoría de "${product.name}" está inactiva`)

  db.transaction(() => {
    const existing = findMergeableItem(db, order.id, product.id, product.price)
    if (existing) {
      const newQuantity = existing.quantity + quantity
      updateOrderItem(db, existing.id, {
        quantity: newQuantity,
        lineTotal: newQuantity * existing.unitPrice
      })
    } else {
      insertOrderItem(db, {
        id: randomUUID(),
        orderId: order.id,
        productId: product.id,
        productName: product.name,
        unitPrice: product.price,
        quantity,
        lineTotal: quantity * product.price,
        notes: null,
        addedBy: user.id,
        addedAt: new Date().toISOString()
      })
    }
    refreshSubtotal(db, order.id)
  })
  return getOrderDetail(db, order.id)
}

// A bill without a table can change between "Comer en el lugar", "Recoger" and
// "Domicilio" (the customer changes their mind). Leaving delivery clears its fee.
export function setOrderType(db: AppDatabase, orderId: unknown, type: unknown): OrderDetail {
  const order = getOpenOrder(db, idSchema.parse(orderId))
  const newType = orderTypeChangeSchema.parse(type)
  // With tables, a table bill stays a table bill. Without tables (a bar), a bill
  // opened when tables were still on can become eat here, pick up or delivery.
  if (order.type === 'DINE_IN' && getBusiness(db).useTables) {
    throw new AppError('Una cuenta de mesa no cambia de tipo')
  }
  if (newType === order.type) return getOrderDetail(db, order.id)

  db.transaction(() => {
    updateOrder(db, order.id, {
      type: newType,
      tableId: null,
      deliveryFee: newType === 'DELIVERY' ? order.deliveryFee : 0,
      updatedAt: new Date().toISOString()
    })
    recordAudit(db, {
      action: 'ORDER_TYPE_CHANGED',
      entity: 'order',
      entityId: order.id,
      before: { type: order.type, deliveryFee: order.deliveryFee },
      after: { type: newType }
    })
  })
  return getOrderDetail(db, order.id)
}

// What the customer pays for the delivery. It changes with the distance, so it
// can be edited until the order is charged.
export function setDeliveryFee(db: AppDatabase, orderId: unknown, fee: unknown): OrderDetail {
  const order = getOpenOrder(db, idSchema.parse(orderId))
  if (order.type !== 'DELIVERY') throw new AppError('Solo los domicilios tienen valor de domicilio')
  const deliveryFee = deliveryFeeSchema.parse(fee)
  if (deliveryFee === order.deliveryFee) return getOrderDetail(db, order.id)

  db.transaction(() => {
    updateOrder(db, order.id, { deliveryFee, updatedAt: new Date().toISOString() })
    recordAudit(db, {
      action: 'DELIVERY_FEE_CHANGED',
      entity: 'order',
      entityId: order.id,
      before: { deliveryFee: order.deliveryFee },
      after: { deliveryFee }
    })
  })
  return getOrderDetail(db, order.id)
}

// CU-03 / CU-05: lowering a quantity or removing a line is a cancellation. The
// waiter may do it without authorization (RN-14), but it is always recorded (RN-15).
// TODO(settings): ask for an admin password when "require_cancel_auth" is on (RN-16).
export function changeItemQuantity(
  db: AppDatabase,
  itemId: unknown,
  quantity: unknown
): OrderDetail {
  const user = requireSession()
  const item = getActiveItem(db, idSchema.parse(itemId))
  const newQuantity = itemQuantitySchema.parse(quantity)
  getOpenOrder(db, item.orderId)

  if (newQuantity === item.quantity) return getOrderDetail(db, item.orderId)
  // Adding units goes through the shift check like any sale (RN-01);
  // removing them is a cancellation.
  if (newQuantity > item.quantity) requireShiftForSales(db)
  else requirePermission('order.cancel')

  db.transaction(() => {
    if (newQuantity === 0) {
      updateOrderItem(db, item.id, { removedBy: user.id, removedAt: new Date().toISOString() })
      recordAudit(db, {
        action: 'ITEM_REMOVED',
        entity: 'order',
        entityId: item.orderId,
        before: describeItem(item)
      })
    } else {
      updateOrderItem(db, item.id, {
        quantity: newQuantity,
        lineTotal: newQuantity * item.unitPrice
      })
      if (newQuantity < item.quantity) {
        recordAudit(db, {
          action: 'ITEM_QUANTITY_REDUCED',
          entity: 'order',
          entityId: item.orderId,
          before: describeItem(item),
          after: { quantity: newQuantity }
        })
      }
    }
    refreshSubtotal(db, item.orderId)
  })
  return getOrderDetail(db, item.orderId)
}

export function setItemNotes(db: AppDatabase, itemId: unknown, notes: unknown): OrderDetail {
  const item = getActiveItem(db, idSchema.parse(itemId))
  getOpenOrder(db, item.orderId)
  updateOrderItem(db, item.id, { notes: itemNotesSchema.parse(notes) })
  return getOrderDetail(db, item.orderId)
}

// Name the bill after it was opened: e.g. the takeaway customer gives their name later.
export function setOrderLabel(db: AppDatabase, orderId: unknown, label: unknown): OrderDetail {
  const order = getOpenOrder(db, idSchema.parse(orderId))
  updateOrder(db, order.id, {
    label: orderLabelSchema.parse(label),
    updatedAt: new Date().toISOString()
  })
  return getOrderDetail(db, order.id)
}

// Extras and indications for one line ("+ tocineta", "sin cebolla"). The line
// keeps the product price it was added with (RN-17) and adds the chosen options,
// copied at today's prices. All options are optional: an empty list clears them.
export function setItemModifiers(
  db: AppDatabase,
  itemId: unknown,
  modifierIds: unknown
): OrderDetail {
  const item = getActiveItem(db, idSchema.parse(itemId))
  getOpenOrder(db, item.orderId)
  const input = itemModifiersSchema.parse(modifierIds)
  const ids = [...new Set(input.modifierIds)]

  const product = findProductById(db, item.productId)
  const available = new Map(
    findAllModifiers(db)
      .filter(
        (modifier) =>
          modifier.isActive && product && modifier.categoryIds.includes(product.categoryId)
      )
      .map((modifier) => [modifier.id, modifier])
  )
  const chosen: OrderItemModifier[] = ids.map((id) => {
    const modifier = available.get(id)
    if (!modifier) throw new AppError('Esa opción no está disponible para este producto')
    return { modifierId: modifier.id, name: modifier.name, price: modifier.price }
  })
  // Typed at the moment ("Salsa de ajo" + 2.000): not in Productos → Adiciones.
  for (const typed of input.custom) chosen.push({ modifierId: null, ...typed })

  const sum = (list: { price: number }[]): number => list.reduce((total, m) => total + m.price, 0)
  const basePrice = item.unitPrice - sum(item.modifiers)
  const unitPrice = basePrice + sum(chosen)

  db.transaction(() => {
    replaceItemModifiers(db, item.id, chosen, randomUUID)
    updateOrderItem(db, item.id, { unitPrice, lineTotal: unitPrice * item.quantity })
    recordAudit(db, {
      action: 'ITEM_OPTIONS_CHANGED',
      entity: 'order',
      entityId: item.orderId,
      before: {
        product: item.productName,
        options: item.modifiers.map((m) => m.name),
        unitPrice: item.unitPrice
      },
      after: { options: chosen.map((m) => m.name), unitPrice }
    })
    refreshSubtotal(db, item.orderId)
  })
  return getOrderDetail(db, item.orderId)
}

// A whole-bill discount. Anyone can apply it, but who, how much and why is
// always recorded.
export function setDiscount(db: AppDatabase, orderId: unknown, input: unknown): OrderDetail {
  const order = getOpenOrder(db, idSchema.parse(orderId))
  const { type, value, reason } = discountInputSchema.parse(input)
  const discountAmount = discountAmountFor(order.subtotal, type, value)

  db.transaction(() => {
    updateOrder(db, order.id, {
      discountType: type,
      discountValue: value,
      discountAmount,
      discountReason: reason,
      updatedAt: new Date().toISOString()
    })
    recordAudit(db, {
      action: 'DISCOUNT_APPLIED',
      entity: 'order',
      entityId: order.id,
      before: order.discountType
        ? { type: order.discountType, value: order.discountValue }
        : undefined,
      after: { type, value, amount: discountAmount, reason }
    })
  })
  return getOrderDetail(db, order.id)
}

export function removeDiscount(db: AppDatabase, orderId: unknown): OrderDetail {
  const order = getOpenOrder(db, idSchema.parse(orderId))
  if (!order.discountType) return getOrderDetail(db, order.id)

  db.transaction(() => {
    updateOrder(db, order.id, {
      discountType: null,
      discountValue: 0,
      discountAmount: 0,
      discountReason: null,
      updatedAt: new Date().toISOString()
    })
    recordAudit(db, {
      action: 'DISCOUNT_REMOVED',
      entity: 'order',
      entityId: order.id,
      before: { type: order.discountType, value: order.discountValue, amount: order.discountAmount }
    })
  })
  return getOrderDetail(db, order.id)
}

// CU-05: the bill is kept with status CANCELLED, never deleted, and inventory is
// not touched because nothing was charged (RN-28).
export function cancelOrder(db: AppDatabase, orderId: unknown): Order {
  const user = requireSession()
  const order = getOpenOrder(db, idSchema.parse(orderId))
  const items = findActiveItems(db, order.id)

  db.transaction(() => {
    const now = new Date().toISOString()
    updateOrder(db, order.id, {
      status: 'CANCELLED',
      cancelledBy: user.id,
      cancelledAt: now,
      updatedAt: now
    })
    recordAudit(db, {
      action: 'ORDER_CANCELLED',
      entity: 'order',
      entityId: order.id,
      before: { table: order.tableName, subtotal: order.subtotal, items: items.map(describeItem) }
    })
  })
  return getExistingOrder(db, order.id)
}

// Recalculates the subtotal and, with it, the discount: a percentage grows with
// the bill, and a fixed amount is capped if products are removed.
function refreshSubtotal(db: AppDatabase, orderId: string): void {
  const order = getExistingOrder(db, orderId)
  const subtotal = sumActiveItems(db, orderId)
  updateOrder(db, orderId, {
    subtotal,
    discountAmount: discountAmountFor(subtotal, order.discountType, order.discountValue),
    updatedAt: new Date().toISOString()
  })
}

function describeItem(item: OrderItem): object {
  return { product: item.productName, quantity: item.quantity, unitPrice: item.unitPrice }
}

function getExistingOrder(db: AppDatabase, id: string): Order {
  const order = findOrderById(db, id)
  if (!order) throw new AppError('La cuenta no existe')
  return order
}

function getOpenOrder(db: AppDatabase, id: string): Order {
  const order = getExistingOrder(db, id)
  if (order.status === 'PAID') throw new AppError('Esta cuenta ya fue cobrada')
  if (order.status === 'CANCELLED') throw new AppError('Esta cuenta fue cancelada')
  if (order.status === 'VOIDED') throw new AppError('Esta venta fue anulada')
  return order
}

function getActiveItem(db: AppDatabase, id: string): OrderItem {
  const item = findActiveItemById(db, id)
  if (!item) throw new AppError('Ese producto ya no está en la cuenta')
  return item
}
