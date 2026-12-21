import type { AppDatabase } from '../database/client'
import { chargeOrder, listPaymentMethods } from '../services/billing.service'
import { handle } from './handle'

export function registerBillingIpc(db: AppDatabase): void {
  handle('payments:methods', 'session', () => listPaymentMethods(db))
  // RN-23a: only roles with order.charge (cashier, admin) can charge.
  handle('orders:charge', 'order.charge', (orderId, input) => chargeOrder(db, orderId, input))
}
