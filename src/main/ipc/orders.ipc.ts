import type { AppDatabase } from '../database/client'
import {
  addItem,
  cancelOrder,
  changeItemQuantity,
  createOrder,
  getOrderDetail,
  listOpenOrders,
  removeDiscount,
  setDeliveryFee,
  setOrderType,
  setDiscount,
  setItemModifiers,
  setItemNotes,
  setOrderLabel
} from '../services/orders.service'
import { moveItems, moveOrderToTable } from '../services/transfer.service'
import { handle } from './handle'

export function registerOrdersIpc(db: AppDatabase): void {
  handle('orders:open', 'session', () => listOpenOrders(db))
  handle('orders:get', 'session', (id) => getOrderDetail(db, id))
  handle('orders:create', 'order.create', (input) => createOrder(db, input))
  handle('orders:add-item', 'order.edit', (orderId, input) => addItem(db, orderId, input))
  handle('orders:set-type', 'order.edit', (orderId, type) => setOrderType(db, orderId, type))
  handle('orders:set-delivery-fee', 'order.edit', (orderId, fee) =>
    setDeliveryFee(db, orderId, fee)
  )
  // Raising needs order.edit; lowering is a cancellation and the service also
  // checks order.cancel (RN-14).
  handle('orders:set-quantity', 'order.edit', (itemId, quantity) =>
    changeItemQuantity(db, itemId, quantity)
  )
  handle('orders:set-notes', 'order.edit', (itemId, notes) => setItemNotes(db, itemId, notes))
  handle('orders:set-label', 'order.edit', (orderId, label) => setOrderLabel(db, orderId, label))
  handle('orders:cancel', 'order.cancel', (orderId) => cancelOrder(db, orderId))
  handle('orders:set-discount', 'order.discount', (orderId, input) =>
    setDiscount(db, orderId, input)
  )
  handle('orders:remove-discount', 'order.discount', (orderId) => removeDiscount(db, orderId))
  handle('orders:move-to-table', 'order.edit', (orderId, input) =>
    moveOrderToTable(db, orderId, input)
  )
  handle('orders:move-items', 'order.edit', (orderId, input) => moveItems(db, orderId, input))
  handle('orders:set-item-options', 'order.edit', (itemId, modifierIds) =>
    setItemModifiers(db, itemId, modifierIds)
  )
}
