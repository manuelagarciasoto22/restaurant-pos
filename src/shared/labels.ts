import type { Order, OrderType } from './types'

export const orderTypeLabels: Record<OrderType, string> = {
  DINE_IN: 'Mesa',
  COUNTER: 'Comer en el lugar',
  TAKEAWAY: 'Recoger',
  DELIVERY: 'Domicilio'
}

// "Mesa 5 · Juan", "Recoger", "Domicilio · Calle 10"
export function orderTitle(order: Pick<Order, 'type' | 'tableName' | 'label'>): string {
  const base = order.tableName ?? orderTypeLabels[order.type]
  return order.label ? `${base} · ${order.label}` : base
}
