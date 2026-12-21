import { asc, eq, max, sql } from 'drizzle-orm'
import type { Payment, PaymentMethod } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { orders, paymentMethods, payments } from '../database/schema'

type PaymentRow = typeof payments.$inferInsert

export function findAllPaymentMethods(db: AppDatabase): PaymentMethod[] {
  return db.select().from(paymentMethods).orderBy(asc(paymentMethods.sortOrder)).all()
}

export function findPaymentsByOrder(db: AppDatabase, orderId: string): Payment[] {
  return db
    .select({
      id: payments.id,
      orderId: payments.orderId,
      paymentMethodId: payments.paymentMethodId,
      methodName: paymentMethods.name,
      amount: payments.amount,
      receivedAmount: payments.receivedAmount,
      changeAmount: payments.changeAmount,
      refundOf: payments.refundOf,
      createdAt: payments.createdAt
    })
    .from(payments)
    .innerJoin(paymentMethods, eq(payments.paymentMethodId, paymentMethods.id))
    .where(eq(payments.orderId, orderId))
    .orderBy(asc(payments.createdAt))
    .all()
}

export function insertPayment(db: AppDatabase, payment: PaymentRow): void {
  db.insert(payments).values(payment).run()
}

export function getNextReceiptNumber(db: AppDatabase): number {
  const row = db
    .select({ value: max(orders.receiptNumber) })
    .from(orders)
    .get()
  return (row?.value ?? 0) + 1
}

// Totals per payment method for one shift, for the cash closing (RN-05).
export function sumPaymentsByMethod(
  db: AppDatabase,
  shiftId: string
): { methodId: string; method: string; isCash: boolean; total: number }[] {
  return db
    .select({
      methodId: paymentMethods.id,
      method: paymentMethods.name,
      isCash: paymentMethods.isCash,
      total: sql<number>`sum(${payments.amount})`
    })
    .from(payments)
    .innerJoin(paymentMethods, eq(payments.paymentMethodId, paymentMethods.id))
    .where(eq(payments.shiftId, shiftId))
    .groupBy(paymentMethods.id)
    .orderBy(asc(paymentMethods.sortOrder))
    .all()
}

// Tips of the bills charged in this shift (RN-22).
export function sumTipsForShift(db: AppDatabase, shiftId: string): number {
  return (
    db
      .select({
        value: sql<number>`coalesce(sum(${orders.tipAmount}), 0)`
      })
      .from(orders)
      .where(
        sql`${orders.status} = 'PAID' and ${orders.id} in (select ${payments.orderId} from ${payments} where ${payments.shiftId} = ${shiftId})`
      )
      .get()?.value ?? 0
  )
}

// Delivery fees of the bills charged in this shift: the drawer has them, but they
// are the delivery person's.
export function sumDeliveryFeesForShift(db: AppDatabase, shiftId: string): number {
  return (
    db
      .select({ value: sql<number>`coalesce(sum(${orders.deliveryFee}), 0)` })
      .from(orders)
      .where(
        sql`${orders.status} = 'PAID' and ${orders.id} in (select ${payments.orderId} from ${payments} where ${payments.shiftId} = ${shiftId})`
      )
      .get()?.value ?? 0
  )
}

// Money given back in this shift for voided sales (a positive number).
export function sumRefundsForShift(db: AppDatabase, shiftId: string): number {
  return (
    db
      .select({ value: sql<number>`coalesce(-sum(${payments.amount}), 0)` })
      .from(payments)
      .where(sql`${payments.shiftId} = ${shiftId} and ${payments.refundOf} is not null`)
      .get()?.value ?? 0
  )
}
