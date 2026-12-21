import { randomUUID } from 'crypto'
import { z } from 'zod'
import { discountAmountFor } from '@shared/billing'
import { voidSaleSchema } from '@shared/schemas/void.schema'
import type { OrderDetail, SessionUser } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import { applyMovement, findSoldQuantitiesForOrder } from '../repositories/inventory.repository'
import { replaceItemModifiers } from '../repositories/modifiers.repository'
import {
  findActiveItems,
  findOrderById,
  insertOrder,
  insertOrderItem,
  sumActiveItems,
  updateOrder
} from '../repositories/orders.repository'
import { findPaymentsByOrder, insertPayment } from '../repositories/payments.repository'
import { findTableById } from '../repositories/tables.repository'
import { findPermissionsByRole, findUserWithHashByUsername } from '../repositories/users.repository'
import { verifyPassword } from '../security/password'
import { requireSession } from '../security/session'
import { recordAudit } from './audit.service'
import { requireShiftForSales } from './cash.service'
import { getOrderDetail } from './orders.service'

const idSchema = z.string().min(1)

// Voiding a charged sale (Fase D). The sale is never deleted: it becomes VOIDED,
// keeps its receipt number, and in one transaction:
//  - every payment is given back with a negative payment in the open shift, so the
//    cash closing expects less cash if cash was returned;
//  - optionally, what the sale took from stock goes back (RETURN movements);
//  - optionally, a new open bill is created with the same products to charge again.
// A cashier can start it, but an administrator must authorize it with a password.
export async function voidSale(
  db: AppDatabase,
  orderId: unknown,
  input: unknown
): Promise<{ voided: OrderDetail; reopenedOrderId: string | null }> {
  const user = requireSession()
  const id = idSchema.parse(orderId)
  const { reason, restock, reopen, authorizer } = voidSaleSchema.parse(input)

  const order = findOrderById(db, id)
  if (!order) throw new AppError('La venta no existe')
  if (order.status === 'VOIDED') throw new AppError('Esta venta ya fue anulada')
  if (order.status !== 'PAID') throw new AppError('Solo se anulan ventas cobradas')

  // Refunds belong to the shift open now, like any other money movement (RN-09).
  const shift = requireShiftForSales(db)
  const authorizedBy = await authorize(db, user, authorizer.username, authorizer.password)

  if (reopen && order.tableId) {
    const table = findTableById(db, order.tableId)
    if (!table?.isActive) {
      throw new AppError('La mesa de esta venta ya no está activa: desmarca "reabrir la cuenta"')
    }
  }

  const items = findActiveItems(db, order.id)
  const originalPayments = findPaymentsByOrder(db, order.id).filter((p) => p.refundOf === null)
  let reopenedOrderId: string | null = null

  db.transaction(() => {
    const now = new Date().toISOString()

    for (const payment of originalPayments) {
      insertPayment(db, {
        id: randomUUID(),
        orderId: order.id,
        paymentMethodId: payment.paymentMethodId,
        shiftId: shift.id,
        amount: -payment.amount,
        changeAmount: 0,
        refundOf: payment.id,
        reference: 'Anulación',
        createdBy: user.id,
        createdAt: now
      })
    }

    if (restock) {
      for (const sold of findSoldQuantitiesForOrder(db, order.id)) {
        applyMovement(db, {
          productId: sold.productId,
          type: 'RETURN',
          quantity: sold.quantity,
          reason: `Anulación factura ${order.receiptNumber}`,
          orderId: order.id,
          userId: user.id
        })
      }
    }

    if (reopen) {
      reopenedOrderId = randomUUID()
      insertOrder(db, {
        id: reopenedOrderId,
        type: order.type,
        status: 'OPEN',
        tableId: order.tableId,
        label: order.label,
        openedShiftId: shift.id,
        openedBy: user.id,
        openedAt: now,
        discountType: order.discountType,
        discountValue: order.discountValue,
        discountReason: order.discountReason,
        deliveryFee: order.deliveryFee,
        updatedAt: now
      })
      // Same products, prices and options as the voided sale (it is the same
      // consumption, charged again), not today's prices.
      for (const item of items) {
        const newItemId = randomUUID()
        insertOrderItem(db, {
          id: newItemId,
          orderId: reopenedOrderId,
          productId: item.productId,
          productName: item.productName,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
          notes: item.notes,
          addedBy: user.id,
          addedAt: now
        })
        replaceItemModifiers(db, newItemId, item.modifiers, randomUUID)
      }
      const subtotal = sumActiveItems(db, reopenedOrderId)
      updateOrder(db, reopenedOrderId, {
        subtotal,
        discountAmount: discountAmountFor(subtotal, order.discountType, order.discountValue)
      })
    }

    updateOrder(db, order.id, {
      status: 'VOIDED',
      voidedBy: user.id,
      voidAuthorizedBy: authorizedBy.id,
      voidedAt: now,
      voidReason: reason,
      reopenedAs: reopenedOrderId,
      updatedAt: now
    })

    recordAudit(db, {
      action: 'SALE_VOIDED',
      entity: 'order',
      entityId: order.id,
      before: { receipt: order.receiptNumber, total: order.total, status: 'PAID' },
      after: {
        reason,
        authorizedBy: authorizedBy.username,
        refunded: originalPayments.map((p) => ({ method: p.methodName, amount: p.amount })),
        restock,
        reopenedAs: reopenedOrderId
      }
    })
  })

  return { voided: getOrderDetail(db, order.id), reopenedOrderId }
}

// The authorizer must be an active user whose role can void sales, proven with
// their own password. A cashier types an administrator's username and password.
async function authorize(
  db: AppDatabase,
  session: SessionUser,
  username: string | null,
  password: string
): Promise<{ id: string; username: string }> {
  const candidate = findUserWithHashByUsername(db, username ?? session.username)
  const passwordOk = candidate ? await verifyPassword(password, candidate.passwordHash) : false
  if (!candidate || !passwordOk || !candidate.isActive) {
    throw new AppError('Usuario o contraseña de autorización incorrectos')
  }
  if (!findPermissionsByRole(db, candidate.roleId).includes('sale.void')) {
    throw new AppError(`${candidate.name} no puede autorizar anulaciones`)
  }
  return { id: candidate.id, username: candidate.username }
}
