import { sql } from 'drizzle-orm'
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

// Single-row table: the business this installation belongs to.
// Starts small on purpose; the remaining fields from docs/modelo-de-datos.md
// are added later through migrations.
export const businessSettings = sqliteTable('business_settings', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // RN-18/19: prices exclude tax; tax is off by default and each business decides.
  taxEnabled: integer('tax_enabled', { mode: 'boolean' }).notNull().default(false),
  taxRateBp: integer('tax_rate_bp').notNull().default(1900),
  // RN-20: suggested tip percentage, never mandatory.
  tipEnabled: integer('tip_enabled', { mode: 'boolean' }).notNull().default(true),
  tipRateBp: integer('tip_rate_bp').notNull().default(1000),
  // Shown on the receipt header.
  nit: text('nit'),
  phone: text('phone'),
  address: text('address'),
  email: text('email'),
  // Instagram, Facebook or website, as the business wants it printed.
  social: text('social'),
  // The logo as a small image data URL (resized in the app before saving), so it
  // travels inside the database and its backups.
  logo: text('logo'),
  logoOnReceipt: integer('logo_on_receipt', { mode: 'boolean' }).notNull().default(true),
  // Off for places that do not assign tables (a bar): the Mesas screen becomes a
  // list of open bills ("Cuentas") and every bill is eat here, pick up or delivery.
  useTables: integer('use_tables', { mode: 'boolean' }).notNull().default(true),
  // Hour (0-12) when the working day ends. A bar that closes at 2 a.m. uses 6: a
  // sale at 12:30 a.m. still counts for the day before in "Hoy", "Ayer" and by day.
  dayEndHour: integer('day_end_hour').notNull().default(0),
  receiptFooter: text('receipt_footer').notNull().default('¡Gracias por su visita!'),
  // Windows printer name; null means "not configured yet".
  printerName: text('printer_name'),
  paperWidthMm: integer('paper_width_mm').notNull().default(80),
  // Paper fed after the receipt so all the text passes the cutter, which sits 2-3 cm
  // above the print head (Digital POS E200i). Without it the end of each receipt
  // came out at the top of the next one. The seed and migration 0020 use 35 mm.
  receiptExtraMm: integer('receipt_extra_mm').notNull().default(10),
  // escpos: commands straight to a thermal printer (it feeds to its own cutter and
  // cuts after the text). driver: a page through the Windows driver, for regular
  // printers and "Microsoft Print to PDF".
  printMode: text('print_mode', { enum: ['escpos', 'driver'] })
    .notNull()
    .default('escpos'),
  // Null: the default folder inside the app data. Can point to a USB drive or a
  // synced folder (OneDrive, Google Drive) to survive a broken computer.
  backupDir: text('backup_dir'),
  backupKeep: integer('backup_keep').notNull().default(7),
  autoBackup: integer('auto_backup', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
})

export const categories = sqliteTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
})

export const products = sqliteTable(
  'products',
  {
    id: text('id').primaryKey(),
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id),
    name: text('name').notNull(),
    description: text('description'),
    // Integer pesos, never decimals (see docs/modelo-de-datos.md).
    price: integer('price').notNull(),
    cost: integer('cost'),
    sku: text('sku'),
    // Off for things that are not counted, like "Servicio a domicilio".
    trackInventory: integer('track_inventory', { mode: 'boolean' }).notNull().default(false),
    // A cached copy of SUM(inventory_movements.quantity), updated in the same
    // transaction as every movement. The movements are the source of truth.
    stock: integer('stock').notNull().default(0),
    minStock: integer('min_stock'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull()
  },
  (table) => [
    index('products_category_id_idx').on(table.categoryId),
    // SQLite allows many NULLs in a unique index, so products without SKU are fine.
    uniqueIndex('products_sku_unique').on(table.sku)
  ]
)

// "dining" avoids confusing restaurant tables with database tables.
// There is no status column: a table is occupied when it has an open order (RN-12).
export const diningTables = sqliteTable('dining_tables', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  capacity: integer('capacity'),
  // Optional area to group tables on the Mesas screen: "Salón", "Terraza", "Barra".
  zone: text('zone'),
  sortOrder: integer('sort_order').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
})

export const roles = sqliteTable('roles', {
  id: text('id').primaryKey(),
  code: text('code', { enum: ['ADMIN', 'CASHIER', 'WAITER', 'KITCHEN'] })
    .notNull()
    .unique(),
  name: text('name').notNull()
})

// Permission names are defined in code (shared/permissions.ts); this table only
// says which role has which, so a restaurant could adjust roles without new code.
export const rolePermissions = sqliteTable(
  'role_permissions',
  {
    roleId: text('role_id')
      .notNull()
      .references(() => roles.id),
    permission: text('permission').notNull()
  },
  (table) => [primaryKey({ columns: [table.roleId, table.permission] })]
)

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  roleId: text('role_id')
    .notNull()
    .references(() => roles.id),
  name: text('name').notNull(),
  // Always stored in lowercase so "Manuela" and "manuela" are the same user.
  username: text('username').notNull().unique(),
  // Never the password itself: see security/password.ts.
  passwordHash: text('password_hash').notNull(),
  // Hash of the one-time recovery code, the offline way to recover a forgotten
  // password (there is no email without internet). Null: no code generated yet.
  recoveryCodeHash: text('recovery_code_hash'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
})

// A cash shift ("turno"): from opening the cash drawer to closing it (RN-09).
export const cashShifts = sqliteTable(
  'cash_shifts',
  {
    id: text('id').primaryKey(),
    status: text('status', { enum: ['OPEN', 'CLOSED'] }).notNull(),
    openedBy: text('opened_by')
      .notNull()
      .references(() => users.id),
    openedAt: text('opened_at').notNull(),
    openingAmount: integer('opening_amount').notNull(),
    closedBy: text('closed_by').references(() => users.id),
    closedAt: text('closed_at'),
    // Frozen at closing time so the report never changes afterwards.
    expectedCash: integer('expected_cash'),
    countedCash: integer('counted_cash'),
    difference: integer('difference')
  },
  (table) => [
    // RN-02: the database itself refuses a second open shift.
    uniqueIndex('cash_shifts_one_open')
      .on(table.status)
      .where(sql`status = 'OPEN'`),
    index('cash_shifts_opened_at_idx').on(table.openedAt)
  ]
)

// A customer's bill ("cuenta"). A table can have several open at once (RN-11),
// and counter/takeaway orders have no table (RN-10).
export const orders = sqliteTable(
  'orders',
  {
    id: text('id').primaryKey(),
    // Consecutive receipt number, assigned only when charged so cancelled orders
    // leave no gaps in the printed receipts.
    receiptNumber: integer('receipt_number').unique(),
    type: text('type', { enum: ['DINE_IN', 'COUNTER', 'TAKEAWAY', 'DELIVERY'] }).notNull(),
    // VOIDED: a charged sale that was annulled. It is never deleted (it keeps its
    // receipt number) and its payments are refunded with negative payments.
    status: text('status', { enum: ['OPEN', 'PAID', 'CANCELLED', 'VOIDED'] }).notNull(),
    tableId: text('table_id').references(() => diningTables.id),
    // Optional name to tell apart several bills ("Juan", "Cuenta 2").
    label: text('label'),
    openedShiftId: text('opened_shift_id')
      .notNull()
      .references(() => cashShifts.id),
    openedBy: text('opened_by')
      .notNull()
      .references(() => users.id),
    openedAt: text('opened_at').notNull(),
    subtotal: integer('subtotal').notNull().default(0),
    // Delivery orders: what the customer pays for the delivery. It varies with the
    // distance, so it is typed per order. It belongs to the delivery person, like
    // tips: it is part of the total charged but not of the restaurant's sales.
    deliveryFee: integer('delivery_fee').notNull().default(0),
    // Whole-bill discount: a percentage (basis points) or a fixed amount (pesos).
    // discount_amount is the pesos it comes to, kept up to date while the bill is
    // open and frozen when it is charged.
    discountType: text('discount_type', { enum: ['PERCENT', 'AMOUNT'] }),
    discountValue: integer('discount_value').notNull().default(0),
    discountAmount: integer('discount_amount').notNull().default(0),
    discountReason: text('discount_reason'),
    // Copies taken at charge time so a reprint never changes (RN-33).
    taxRateBp: integer('tax_rate_bp').notNull().default(0),
    taxAmount: integer('tax_amount').notNull().default(0),
    tipRateBp: integer('tip_rate_bp').notNull().default(0),
    tipAmount: integer('tip_amount').notNull().default(0),
    total: integer('total').notNull().default(0),
    // Business name, NIT, phone, address and footer as they were when charged,
    // as JSON, so a reprint shows exactly the original receipt (RN-33).
    receiptHeader: text('receipt_header'),
    printCount: integer('print_count').notNull().default(0),
    paidBy: text('paid_by').references(() => users.id),
    paidAt: text('paid_at'),
    cancelledBy: text('cancelled_by').references(() => users.id),
    cancelledAt: text('cancelled_at'),
    voidedBy: text('voided_by').references(() => users.id),
    // The administrator whose password authorized the void.
    voidAuthorizedBy: text('void_authorized_by').references(() => users.id),
    voidedAt: text('voided_at'),
    voidReason: text('void_reason'),
    // When the void reopened the bill to charge it again: the new bill.
    reopenedAs: text('reopened_as'),
    // A bill joined into another one: its products moved there and it was closed
    // as CANCELLED without being a real cancellation.
    mergedInto: text('merged_into'),
    updatedAt: text('updated_at').notNull()
  },
  (table) => [
    index('orders_status_table_idx').on(table.status, table.tableId),
    index('orders_opened_at_idx').on(table.openedAt)
  ]
)

export const orderItems = sqliteTable(
  'order_items',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id),
    productId: text('product_id')
      .notNull()
      .references(() => products.id),
    // Copies of the product at the moment it was added (RN-17): changing the
    // product later never changes this line.
    productName: text('product_name').notNull(),
    unitPrice: integer('unit_price').notNull(),
    quantity: integer('quantity').notNull(),
    lineTotal: integer('line_total').notNull(),
    notes: text('notes'),
    addedBy: text('added_by')
      .notNull()
      .references(() => users.id),
    addedAt: text('added_at').notNull(),
    // Removing never deletes the row: it stays as a record of what was cancelled (RN-15).
    removedBy: text('removed_by').references(() => users.id),
    removedAt: text('removed_at')
  },
  (table) => [index('order_items_order_id_idx').on(table.orderId)]
)

// Who did what, for sensitive actions: cancellations, price changes... (RF-019)
export const auditLogs = sqliteTable(
  'audit_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    action: text('action').notNull(),
    entity: text('entity').notNull(),
    entityId: text('entity_id').notNull(),
    beforeData: text('before_data'),
    afterData: text('after_data'),
    createdAt: text('created_at').notNull()
  },
  (table) => [index('audit_logs_entity_idx').on(table.entity, table.entityId)]
)

// RN-24: configurable per business. is_cash decides which ones count for the
// expected cash and can give change (RN-26).
export const paymentMethods = sqliteTable('payment_methods', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  isCash: integer('is_cash', { mode: 'boolean' }).notNull().default(false),
  sortOrder: integer('sort_order').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true)
})

export const payments = sqliteTable(
  'payments',
  {
    id: text('id').primaryKey(),
    orderId: text('order_id')
      .notNull()
      .references(() => orders.id),
    paymentMethodId: text('payment_method_id')
      .notNull()
      .references(() => paymentMethods.id),
    // The shift open when it was charged, not when the bill was opened (RN-09).
    shiftId: text('shift_id')
      .notNull()
      .references(() => cashShifts.id),
    // What this payment covers of the bill. For cash: received minus change.
    amount: integer('amount').notNull(),
    receivedAmount: integer('received_amount'),
    changeAmount: integer('change_amount').notNull().default(0),
    reference: text('reference'),
    // A refund is a negative payment pointing to the payment it gives back.
    refundOf: text('refund_of'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: text('created_at').notNull()
  },
  (table) => [
    index('payments_shift_id_idx').on(table.shiftId),
    index('payments_order_id_idx').on(table.orderId)
  ]
)

// Every change to a product's stock, with who, when and why. Quantity is signed:
// +50 for a purchase, -2 for a sale (RF-014).
export const inventoryMovements = sqliteTable(
  'inventory_movements',
  {
    id: text('id').primaryKey(),
    productId: text('product_id')
      .notNull()
      .references(() => products.id),
    type: text('type', {
      enum: ['INITIAL', 'PURCHASE', 'SALE', 'ADJUSTMENT', 'WASTE', 'RETURN']
    }).notNull(),
    quantity: integer('quantity').notNull(),
    // Stock right after this movement, so the history reads like a bank statement.
    stockAfter: integer('stock_after').notNull(),
    reason: text('reason'),
    orderId: text('order_id').references(() => orders.id),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: text('created_at').notNull()
  },
  (table) => [index('inventory_movements_product_idx').on(table.productId, table.createdAt)]
)

// Optional extras and indications ("Extra tocineta" +4.000, "Sin cebolla" free).
// Defined once and offered to every product of the categories they are linked to.
export const modifiers = sqliteTable('modifiers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // 0 = an indication without cost.
  price: integer('price').notNull().default(0),
  sortOrder: integer('sort_order').notNull(),
  isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull()
})

export const categoryModifiers = sqliteTable(
  'category_modifiers',
  {
    categoryId: text('category_id')
      .notNull()
      .references(() => categories.id),
    modifierId: text('modifier_id')
      .notNull()
      .references(() => modifiers.id)
  },
  (table) => [primaryKey({ columns: [table.categoryId, table.modifierId] })]
)

// The options chosen for one order line, copied like the product name and price
// (RN-17): changing an option later never changes a past sale.
export const orderItemModifiers = sqliteTable(
  'order_item_modifiers',
  {
    id: text('id').primaryKey(),
    orderItemId: text('order_item_id')
      .notNull()
      .references(() => orderItems.id),
    // Null for an addition typed at the moment ("Salsa de ajo" + 2.000) instead
    // of one configured in Productos → Adiciones.
    modifierId: text('modifier_id').references(() => modifiers.id),
    name: text('name').notNull(),
    price: integer('price').notNull()
  },
  (table) => [index('order_item_modifiers_item_idx').on(table.orderItemId)]
)
