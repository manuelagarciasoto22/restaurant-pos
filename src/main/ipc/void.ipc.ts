import type { AppDatabase } from '../database/client'
import { voidSale } from '../services/void.service'
import { handle } from './handle'

export function registerVoidIpc(db: AppDatabase): void {
  // Whoever can charge can start a void; the service still demands the password of
  // someone whose role has 'sale.void' (an administrator).
  handle('sales:void', 'order.charge', (orderId, input) => voidSale(db, orderId, input))
}
