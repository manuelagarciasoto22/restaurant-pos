import { and, asc, count, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import type { OpenOrderSummary, Order, OrderItem, PaidOrderSummary } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { diningTables, orderItems, orders, users } from '../database/schema'
import { findItemModifiers } from './modifiers.repository'

type OrderRow = typeof orders.$inferInsert
type OrderItemRow = typeof orderItems.$inferInsert

// users is joined once for who opened the bill and once for who charged it.
const paidByUser = alias(users, 'paid_by_user')
const voidedByUser = alias(users, 'voided_by_user')

// Only lines that were not removed count for totals and receipts.
const activeItem = isNull(orderItems.removedAt)

const orderColumns = {
  id: orders.id,
  receiptNumber: orders.receiptNumber,
  type: orders.type,
  status: orders.status,
  tableId: orders.tableId,
  tableName: diningTables.name,
  label: orders.label,
  openedShiftId: orders.openedShiftId,
  openedByName: users.name,
  openedAt: orders.openedAt,
  subtotal: orders.subtotal,
  discountType: orders.discountType,
  discountValue: orders.discountValue,
  discountAmount: orders.discountAmount,
  discountReason: orders.discountReason,
  taxRateBp: orders.taxRateBp,
  taxAmount: orders.taxAmount,
  tipRateBp: orders.tipRateBp,
  tipAmount: orders.tipAmount,
  deliveryFee: orders.deliveryFee,
  total: orders.total,
  paidAt: orders.paidAt,
  paidByName: paidByUser.name,
  printCount: orders.printCount,
  cancelledAt: orders.cancelledAt,
  voidedAt: orders.voidedAt,
  voidReason: orders.voidReason,
  voidedByName: voidedByUser.name,
  reopenedAs: orders.reopenedAs,
  mergedInto: orders.mergedInto
}

const itemColumns = {
  id: orderItems.id,
  orderId: orderItems.orderId,
  productId: orderItems.productId,
  productName: orderItems.productName,
  unitPrice: orderItems.unitPrice,
  quantity: orderItems.quantity,
  lineTotal: orderItems.lineTotal,
  notes: orderItems.notes,
  addedByName: users.name,
  addedAt: orderItems.addedAt
}

function findOrders(db: AppDatabase, where: SQL): Order[] {
  return db
    .select(orderColumns)
    .from(orders)
    .innerJoin(users, eq(orders.openedBy, users.id))
    .leftJoin(paidByUser, eq(orders.paidBy, paidByUser.id))
    .leftJoin(voidedByUser, eq(orders.voidedBy, voidedByUser.id))
    .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
    .where(where)
    .orderBy(asc(orders.openedAt))
    .all()
}

export function findOrderById(db: AppDatabase, id: string): Order | undefined {
  return findOrders(db, eq(orders.id, id))[0]
}

export function findOpenOrders(db: AppDatabase): OpenOrderSummary[] {
  return db
    .select({
      ...orderColumns,
      itemCount: sql<number>`coalesce((
        select sum(${orderItems.quantity}) from ${orderItems}
        where ${orderItems.orderId} = ${orders.id} and ${orderItems.removedAt} is null
      ), 0)`
    })
    .from(orders)
    .innerJoin(users, eq(orders.openedBy, users.id))
    .leftJoin(paidByUser, eq(orders.paidBy, paidByUser.id))
    .leftJoin(voidedByUser, eq(orders.voidedBy, voidedByUser.id))
    .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
    .where(eq(orders.status, 'OPEN'))
    .orderBy(asc(orders.openedAt))
    .all()
}

export function countOpenOrdersForTable(db: AppDatabase, tableId: string): number {
  return (
    db
      .select({ value: count() })
      .from(orders)
      .where(and(eq(orders.tableId, tableId), eq(orders.status, 'OPEN')))
      .get()?.value ?? 0
  )
}

// Adds each line's chosen options (one extra query for all the lines).
function withModifiers(db: AppDatabase, items: Omit<OrderItem, 'modifiers'>[]): OrderItem[] {
  const byItem = findItemModifiers(
    db,
    items.map((item) => item.id)
  )
  return items.map((item) => ({ ...item, modifiers: byItem.get(item.id) ?? [] }))
}

export function findActiveItems(db: AppDatabase, orderId: string): OrderItem[] {
  return withModifiers(
    db,
    db
      .select(itemColumns)
      .from(orderItems)
      .innerJoin(users, eq(orderItems.addedBy, users.id))
      .where(and(eq(orderItems.orderId, orderId), activeItem))
      .orderBy(asc(orderItems.addedAt))
      .all()
  )
}

export function findActiveItemById(db: AppDatabase, itemId: string): OrderItem | undefined {
  const item = db
    .select(itemColumns)
    .from(orderItems)
    .innerJoin(users, eq(orderItems.addedBy, users.id))
    .where(and(eq(orderItems.id, itemId), activeItem))
    .get()
  return item ? withModifiers(db, [item])[0] : undefined
}

// A line the new unit can join: same product, same price, no notes and no
// options. If the price changed since, the new unit goes to a new line (RN-17);
// a plain tap never adds units to a customized line ("con tocineta").
export function findMergeableItem(
  db: AppDatabase,
  orderId: string,
  productId: string,
  unitPrice: number
): OrderItem | undefined {
  return findActiveItems(db, orderId).find(
    (item) =>
      item.productId === productId &&
      item.unitPrice === unitPrice &&
      item.notes === null &&
      item.modifiers.length === 0
  )
}

export function sumActiveItems(db: AppDatabase, orderId: string): number {
  return (
    db
      .select({ value: sql<number>`coalesce(sum(${orderItems.lineTotal}), 0)` })
      .from(orderItems)
      .where(and(eq(orderItems.orderId, orderId), activeItem))
      .get()?.value ?? 0
  )
}

export function insertOrder(db: AppDatabase, order: OrderRow): void {
  db.insert(orders).values(order).run()
}

export function updateOrder(db: AppDatabase, id: string, changes: Partial<OrderRow>): void {
  db.update(orders).set(changes).where(eq(orders.id, id)).run()
}

export function insertOrderItem(db: AppDatabase, item: OrderItemRow): void {
  db.insert(orderItems).values(item).run()
}

export function updateOrderItem(db: AppDatabase, id: string, changes: Partial<OrderItemRow>): void {
  db.update(orderItems).set(changes).where(eq(orderItems.id, id)).run()
}

// Most recent charged bills first, for the sales list and reprints.
export function findRecentPaidOrders(db: AppDatabase, limit: number): PaidOrderSummary[] {
  return (
    db
      .select({
        id: orders.id,
        receiptNumber: orders.receiptNumber,
        status: orders.status,
        type: orders.type,
        tableName: diningTables.name,
        label: orders.label,
        total: orders.total,
        paidAt: orders.paidAt,
        paidByName: paidByUser.name,
        paymentMethods: sql<string>`coalesce((
          select group_concat(name, ' + ') from (
            select distinct pm.name as name from payments p
            join payment_methods pm on pm.id = p.payment_method_id
            where p.order_id = ${orders.id} and p.refund_of is null
            order by pm.sort_order
          )
        ), '')`
      })
      .from(orders)
      .leftJoin(paidByUser, eq(orders.paidBy, paidByUser.id))
      .leftJoin(diningTables, eq(orders.tableId, diningTables.id))
      // Voided sales stay in the list (marked), so their receipt number is not missing.
      .where(inArray(orders.status, ['PAID', 'VOIDED']))
      .orderBy(desc(orders.receiptNumber))
      .limit(limit)
      .all()
  )
}

export function findReceiptHeaderJson(db: AppDatabase, orderId: string): string | null {
  return (
    db.select({ value: orders.receiptHeader }).from(orders).where(eq(orders.id, orderId)).get()
      ?.value ?? null
  )
}

// Any bill ever opened on this table, whatever its status.
export function countAllOrdersForTable(db: AppDatabase, tableId: string): number {
  return (
    db.select({ value: count() }).from(orders).where(eq(orders.tableId, tableId)).get()?.value ?? 0
  )
}
