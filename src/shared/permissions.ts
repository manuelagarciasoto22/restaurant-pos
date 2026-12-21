// Every action the main process protects. The code checks these names;
// the database only records which role has which of them.
export const PERMISSIONS = [
  'settings.manage',
  'users.manage',
  'products.manage',
  'tables.manage',
  'cash.open',
  'cash.close',
  'order.create',
  'order.edit',
  'order.cancel',
  'order.charge',
  'reports.view',
  'inventory.manage',
  'order.discount',
  'sale.void'
] as const

export type Permission = (typeof PERMISSIONS)[number]

export type RoleCode = 'ADMIN' | 'CASHIER' | 'WAITER' | 'KITCHEN'
