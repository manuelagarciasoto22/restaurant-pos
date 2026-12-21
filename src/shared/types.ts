import type { Permission, RoleCode } from './permissions'

// Types shared by the main process and the renderer.
// The renderer only ever sees these plain objects, never Drizzle or SQLite types.

export type Business = {
  id: string
  name: string
  taxEnabled: boolean
  taxRateBp: number
  tipEnabled: boolean
  tipRateBp: number
  nit: string | null
  phone: string | null
  address: string | null
  email: string | null
  social: string | null
  logo: string | null
  logoOnReceipt: boolean
  useTables: boolean
  dayEndHour: number
  receiptFooter: string
  printerName: string | null
  paperWidthMm: number
  receiptExtraMm: number
  printMode: 'escpos' | 'driver'
  backupDir: string | null
  backupKeep: number
  autoBackup: boolean
  createdAt: string
  updatedAt: string
}

export type Category = {
  id: string
  name: string
  sortOrder: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type Product = {
  id: string
  categoryId: string
  name: string
  description: string | null
  price: number
  cost: number | null
  sku: string | null
  trackInventory: boolean
  stock: number
  minStock: number | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

// What the product list shows: the product plus the name of its category.
export type ProductListItem = Product & { categoryName: string }

export type DiningTable = {
  id: string
  name: string
  capacity: number | null
  zone: string | null
  sortOrder: number
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type Role = {
  id: string
  code: RoleCode
  name: string
}

// A user as the renderer sees it: never includes the password hash.
export type User = {
  id: string
  roleId: string
  roleCode: RoleCode
  roleName: string
  name: string
  username: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

// Shown once after creating the first administrator: the session plus the
// recovery code to write down.
export type SetupAdminResult = { session: SessionUser; recoveryCode: string }

// Who is logged in right now and what they are allowed to do.
export type SessionUser = {
  id: string
  name: string
  username: string
  roleCode: RoleCode
  roleName: string
  permissions: Permission[]
}

export type CashShift = {
  id: string
  status: 'OPEN' | 'CLOSED'
  openedById: string
  openedByName: string
  openedAt: string
  openingAmount: number
  closedById: string | null
  closedByName: string | null
  closedAt: string | null
  expectedCash: number | null
  countedCash: number | null
  difference: number | null
}

// What the cashier sees before closing (RN-05).
export type ShiftSummary = {
  shift: CashShift
  // Cash received from sales in this shift, after change was given back.
  cashSales: number
  expectedCash: number
  salesByMethod: { method: string; total: number }[]
  // Included in the payments above, shown apart because it is not sales (RN-22).
  tips: number
  // Given back in this shift for voided sales (already subtracted above).
  refunds: number
  // Delivery fees charged in this shift: included above, owed to the delivery person.
  deliveryFees: number
}

export type OrderType = 'DINE_IN' | 'COUNTER' | 'TAKEAWAY' | 'DELIVERY'
export type OrderStatus = 'OPEN' | 'PAID' | 'CANCELLED' | 'VOIDED'

export type Order = {
  id: string
  receiptNumber: number | null
  type: OrderType
  status: OrderStatus
  tableId: string | null
  tableName: string | null
  label: string | null
  openedShiftId: string
  openedByName: string
  openedAt: string
  subtotal: number
  discountType: 'PERCENT' | 'AMOUNT' | null
  discountValue: number
  discountAmount: number
  discountReason: string | null
  taxRateBp: number
  taxAmount: number
  tipRateBp: number
  tipAmount: number
  // Delivery orders only; it is the delivery person's, not the restaurant's.
  deliveryFee: number
  total: number
  paidAt: string | null
  paidByName: string | null
  printCount: number
  cancelledAt: string | null
  voidedAt: string | null
  voidReason: string | null
  voidedByName: string | null
  reopenedAs: string | null
  mergedInto: string | null
}

export type OrderItem = {
  id: string
  orderId: string
  productId: string
  productName: string
  unitPrice: number
  quantity: number
  lineTotal: number
  notes: string | null
  // Chosen options; unitPrice already includes their prices.
  modifiers: OrderItemModifier[]
  addedByName: string
  addedAt: string
}

export type OrderItemModifier = {
  // Null for an addition typed on the line ("Salsa de ajo" + 2.000).
  modifierId: string | null
  name: string
  price: number
}

export type Modifier = {
  id: string
  name: string
  price: number
  sortOrder: number
  isActive: boolean
  // Categories whose products offer this option.
  categoryIds: string[]
}

// An order with its active lines (removed lines are kept in the database only)
// and, once charged, its payments.
export type OrderDetail = Order & { items: OrderItem[]; payments: Payment[] }

// For the tables screen: open orders with how many products they have.
export type OpenOrderSummary = Order & { itemCount: number }

export type PaymentMethod = {
  id: string
  name: string
  isCash: boolean
  sortOrder: number
  isActive: boolean
}

export type Payment = {
  id: string
  orderId: string
  paymentMethodId: string
  methodName: string
  amount: number
  receivedAmount: number | null
  changeAmount: number
  // Set on refunds (negative amount): the payment it gives back.
  refundOf: string | null
  createdAt: string
}

// The business data printed on a receipt, frozen when the bill is charged.
export type ReceiptHeader = {
  name: string
  nit: string | null
  phone: string | null
  address: string | null
  // Optional: receipts saved before these fields existed do not have them.
  email?: string | null
  social?: string | null
  footer: string
}

// Everything needed to print one receipt, independent of how it is printed.
export type Receipt = {
  header: ReceiptHeader
  // The current logo (not a snapshot: it is only decoration), or null.
  logo: string | null
  receiptNumber: number
  paidAt: string
  title: string
  cashierName: string
  items: {
    name: string
    quantity: number
    unitPrice: number
    lineTotal: number
    notes: string | null
    modifiers: { name: string; price: number }[]
  }[]
  subtotal: number
  discountAmount: number
  taxRateBp: number
  taxAmount: number
  tipAmount: number
  deliveryFee: number
  total: number
  payments: { method: string; amount: number; received: number | null; change: number }[]
  isCopy: boolean
  isVoided: boolean
}

export type PaidOrderSummary = Pick<
  Order,
  | 'id'
  | 'receiptNumber'
  | 'status'
  | 'type'
  | 'tableName'
  | 'label'
  | 'total'
  | 'paidAt'
  | 'paidByName'
> & {
  // "Efectivo", "Nequi + Efectivo": how it was paid (refunds of a void not included).
  paymentMethods: string
}

export type BackupReason = 'auto' | 'manual' | 'antes-de-actualizar' | 'antes-de-restaurar'

export type BackupFile = {
  fileName: string
  reason: BackupReason | null
  sizeBytes: number
  createdAt: string
}

export type BackupOverview = {
  dir: string
  isDefaultDir: boolean
  backups: BackupFile[]
}

// Everything the reports screen shows for one period. Money in integer pesos.
export type SalesReport = {
  summary: {
    salesCount: number
    // Products sold, without tax or tip: what the restaurant sold.
    netSales: number
    // Discounts given on charged bills (already subtracted from netSales).
    discountTotal: number
    discountCount: number
    taxTotal: number
    tipTotal: number
    // Delivery fees: charged to customers, owed to the delivery person.
    deliveryTotal: number
    deliveryCount: number
    // Everything charged: net sales + tax + tip + delivery fees.
    collected: number
    averageTicket: number
    cancelledCount: number
    cancelledValue: number
    // Charged sales voided in the period (by the date of the void).
    voidCount: number
    voidValue: number
  }
  byDay: { day: string; salesCount: number; netSales: number }[]
  byHour: { hour: number; salesCount: number; netSales: number }[]
  byPaymentMethod: { method: string; total: number }[]
  topProducts: { productId: string; name: string; quantity: number; total: number }[]
  byCategory: { category: string; quantity: number; total: number }[]
  byWaiter: { userId: string; name: string; salesCount: number; netSales: number; tips: number }[]
}

// A product on the inventory screen. `counted` is false until its first count,
// which sets the initial stock and needs no reason.
export type InventoryItem = ProductListItem & { counted: boolean }

export type InventoryMovementType =
  'INITIAL' | 'PURCHASE' | 'SALE' | 'ADJUSTMENT' | 'WASTE' | 'RETURN'

export type InventoryMovement = {
  id: string
  type: InventoryMovementType
  quantity: number
  stockAfter: number
  reason: string | null
  receiptNumber: number | null
  createdByName: string
  createdAt: string
}
