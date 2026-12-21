import type { Permission, RoleCode } from '@shared/permissions'
import type { AppDatabase } from './client'
import { businessSettings, paymentMethods, rolePermissions, roles } from './schema'

export const DEFAULT_BUSINESS_ID = 'default'

// Fixed ids so the seed can run on every startup and always refer to the same rows.
const DEFAULT_ROLES: { id: string; code: RoleCode; name: string; permissions: Permission[] }[] = [
  {
    id: 'admin',
    code: 'ADMIN',
    name: 'Administrador',
    permissions: [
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
    ]
  },
  {
    id: 'cashier',
    code: 'CASHIER',
    name: 'Cajero',
    permissions: [
      'cash.open',
      'cash.close',
      'order.create',
      'order.edit',
      'order.cancel',
      'order.charge',
      'order.discount'
    ]
  },
  // RN-14: waiters can cancel; RN-23a: waiters do not charge. Everyone can discount.
  {
    id: 'waiter',
    code: 'WAITER',
    name: 'Mesero',
    permissions: ['order.create', 'order.edit', 'order.cancel', 'order.discount']
  },
  // The kitchen screen comes in V2; the role exists so users can already be created.
  { id: 'kitchen', code: 'KITCHEN', name: 'Cocina', permissions: [] }
]

// RN-24: a starting list; each business can rename or deactivate them.
const DEFAULT_PAYMENT_METHODS = [
  { id: 'cash', name: 'Efectivo', isCash: true, sortOrder: 1 },
  { id: 'card', name: 'Tarjeta', isCash: false, sortOrder: 2 },
  { id: 'transfer', name: 'Transferencia', isCash: false, sortOrder: 3 },
  { id: 'nequi', name: 'Nequi', isCash: false, sortOrder: 4 },
  { id: 'daviplata', name: 'Daviplata', isCash: false, sortOrder: 5 }
]

// Runs on every startup, like the migrations, so every insert must be safe to repeat:
// onConflictDoNothing() skips the row if it already exists instead of overwriting
// what the owner configured.
export function seedDatabase(db: AppDatabase): void {
  const now = new Date().toISOString()

  db.transaction((tx) => {
    tx.insert(businessSettings)
      .values({
        id: DEFAULT_BUSINESS_ID,
        name: 'Los Helechos',
        receiptExtraMm: 35, // enough for the cutter of common 80 mm printers
        createdAt: now,
        updatedAt: now
      })
      .onConflictDoNothing()
      .run()

    for (const method of DEFAULT_PAYMENT_METHODS) {
      tx.insert(paymentMethods).values(method).onConflictDoNothing().run()
    }

    for (const role of DEFAULT_ROLES) {
      tx.insert(roles)
        .values({ id: role.id, code: role.code, name: role.name })
        .onConflictDoNothing()
        .run()
      for (const permission of role.permissions) {
        tx.insert(rolePermissions)
          .values({ roleId: role.id, permission })
          .onConflictDoNothing()
          .run()
      }
    }
  })
}
