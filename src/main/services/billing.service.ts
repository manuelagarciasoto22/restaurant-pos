import { randomUUID } from 'crypto'
import { z } from 'zod'
import { calculateBill, discountAmountFor, settlePayments, type Tender } from '@shared/billing'
import { chargeOrderSchema } from '@shared/schemas/charge.schema'
import type { OrderDetail, PaymentMethod, ReceiptHeader } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import { findActiveItems, findOrderById, updateOrder } from '../repositories/orders.repository'
import {
  findAllPaymentMethods,
  getNextReceiptNumber,
  insertPayment
} from '../repositories/payments.repository'
import { requireSession } from '../security/session'
import { requireShiftForSales } from './cash.service'
import { getOrderDetail } from './orders.service'
import { discountSoldItems } from './inventory.service'
import { getBusiness } from './settings.service'

const idSchema = z.string().min(1)

export function listPaymentMethods(db: AppDatabase): PaymentMethod[] {
  return findAllPaymentMethods(db)
}

// CU-04: charge a bill. Everything happens in one transaction (PDF §17): the
// payments, the frozen totals and the receipt number are all saved, or none is.
export function chargeOrder(db: AppDatabase, orderId: unknown, input: unknown): OrderDetail {
  const user = requireSession()
  const id = idSchema.parse(orderId)
  const { includeTip, tenders } = chargeOrderSchema.parse(input)
  const shift = requireShiftForSales(db) // RN-01

  const order = findOrderById(db, id)
  if (!order) throw new AppError('La cuenta no existe')
  if (order.status !== 'OPEN') throw new AppError('Esta cuenta ya no está abierta')
  if (findActiveItems(db, order.id).length === 0) {
    throw new AppError('La cuenta no tiene productos')
  }

  // Tax and tip rates are read now and copied into the order, so a later change
  // in Configuración never alters this receipt (RN-33).
  const business = getBusiness(db)
  const taxRateBp = business.taxEnabled ? business.taxRateBp : 0
  const tipRateBp = business.tipEnabled && includeTip ? business.tipRateBp : 0
  // Recomputed from the type and value, so the charged discount always matches them.
  const discountAmount = discountAmountFor(order.subtotal, order.discountType, order.discountValue)
  const deliveryFee = order.type === 'DELIVERY' ? order.deliveryFee : 0
  const bill = calculateBill(order.subtotal, discountAmount, taxRateBp, tipRateBp, deliveryFee)
  const receiptHeader: ReceiptHeader = {
    name: business.name,
    nit: business.nit,
    phone: business.phone,
    address: business.address,
    email: business.email,
    social: business.social,
    footer: business.receiptFooter
  }

  const methods = new Map(findAllPaymentMethods(db).map((method) => [method.id, method]))
  const resolvedTenders: Tender[] = tenders.map((tender) => {
    const method = methods.get(tender.methodId)
    if (!method || !method.isActive) throw new AppError('Método de pago no válido')
    return { methodId: method.id, isCash: method.isCash, amount: tender.amount }
  })

  const settlement = settlePayments(bill.total, resolvedTenders)
  if (!settlement.ok) throw new AppError(settlement.error)

  db.transaction(() => {
    const now = new Date().toISOString()

    for (const tender of resolvedTenders.filter((t) => !t.isCash)) {
      insertPayment(db, {
        id: randomUUID(),
        orderId: order.id,
        paymentMethodId: tender.methodId,
        shiftId: shift.id, // RN-09
        amount: tender.amount,
        changeAmount: 0,
        createdBy: user.id,
        createdAt: now
      })
    }

    // All cash is one payment: the drawer keeps what was received minus the change.
    const cashTender = resolvedTenders.find((t) => t.isCash)
    if (cashTender) {
      insertPayment(db, {
        id: randomUUID(),
        orderId: order.id,
        paymentMethodId: cashTender.methodId,
        shiftId: shift.id,
        amount: settlement.cashApplied,
        receivedAmount: settlement.cashReceived,
        changeAmount: settlement.change,
        createdBy: user.id,
        createdAt: now
      })
    }

    updateOrder(db, order.id, {
      status: 'PAID',
      discountAmount: bill.discountAmount,
      receiptNumber: getNextReceiptNumber(db),
      taxRateBp,
      taxAmount: bill.taxAmount,
      tipRateBp,
      tipAmount: bill.tipAmount,
      deliveryFee: bill.deliveryFee,
      total: bill.total,
      receiptHeader: JSON.stringify(receiptHeader),
      paidBy: user.id,
      paidAt: now,
      updatedAt: now
    })

    // RN-27: stock is discounted now, in this same transaction, never before.
    discountSoldItems(db, order.id, findActiveItems(db, order.id), user.id)
  })

  // The table frees itself: it has no open bill anymore (RN-12).
  return getOrderDetail(db, order.id)
}
