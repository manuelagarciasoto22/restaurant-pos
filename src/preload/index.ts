import { contextBridge, ipcRenderer } from 'electron'
import type { Result } from '@shared/result'
import type {
  BackupSettingsInput,
  BusinessInput,
  LogoInput,
  PrintingSettingsInput
} from '@shared/schemas/business.schema'
import type { CloseShiftInput, OpenShiftInput } from '@shared/schemas/cash.schema'
import type { CategoryInput } from '@shared/schemas/category.schema'
import type { RecordMovementInput } from '@shared/schemas/inventory.schema'
import type { ItemModifiersInput, ModifierInput } from '@shared/schemas/modifier.schema'
import type { ChargeOrderInput } from '@shared/schemas/charge.schema'
import type {
  AddItemInput,
  CreateOrderInput,
  DiscountInput,
  MoveItemsInput
} from '@shared/schemas/order.schema'
import type { ProductInput } from '@shared/schemas/product.schema'
import type { ReportRange } from '@shared/schemas/report.schema'
import type { TableInput } from '@shared/schemas/table.schema'
import type { VoidSaleInput } from '@shared/schemas/void.schema'
import type {
  LoginInput,
  NewRecoveryCodeInput,
  RecoverPasswordInput,
  SetupAdminInput,
  UserCreateInput,
  UserUpdateInput
} from '@shared/schemas/user.schema'
import type {
  BackupOverview,
  Business,
  CashShift,
  Category,
  DiningTable,
  InventoryItem,
  InventoryMovement,
  Modifier,
  OpenOrderSummary,
  Order,
  OrderDetail,
  PaidOrderSummary,
  PaymentMethod,
  Product,
  ProductListItem,
  Role,
  SalesReport,
  SessionUser,
  SetupAdminResult,
  ShiftSummary,
  User
} from '@shared/types'

// Only these functions are visible to the renderer as window.api.
// Never expose ipcRenderer itself: the renderer must not pick arbitrary channels.
const api = {
  app: {
    getVersion: (): Promise<Result<string>> => ipcRenderer.invoke('app:get-version')
  },
  auth: {
    needsSetup: (): Promise<Result<boolean>> => ipcRenderer.invoke('auth:needs-setup'),
    setupAdmin: (input: SetupAdminInput): Promise<Result<SetupAdminResult>> =>
      ipcRenderer.invoke('auth:setup-admin', input),
    login: (input: LoginInput): Promise<Result<SessionUser>> =>
      ipcRenderer.invoke('auth:login', input),
    logout: (): Promise<Result<void>> => ipcRenderer.invoke('auth:logout'),
    currentUser: (): Promise<Result<SessionUser | null>> => ipcRenderer.invoke('auth:current-user'),
    recoverPassword: (input: RecoverPasswordInput): Promise<Result<{ recoveryCode: string }>> =>
      ipcRenderer.invoke('auth:recover-password', input),
    hasRecoveryCode: (): Promise<Result<boolean>> => ipcRenderer.invoke('auth:has-recovery-code'),
    newRecoveryCode: (input: NewRecoveryCodeInput): Promise<Result<{ recoveryCode: string }>> =>
      ipcRenderer.invoke('auth:new-recovery-code', input)
  },
  users: {
    list: (): Promise<Result<User[]>> => ipcRenderer.invoke('users:list'),
    roles: (): Promise<Result<Role[]>> => ipcRenderer.invoke('users:roles'),
    create: (input: UserCreateInput): Promise<Result<User>> =>
      ipcRenderer.invoke('users:create', input),
    update: (id: string, input: UserUpdateInput): Promise<Result<User>> =>
      ipcRenderer.invoke('users:update', id, input),
    setActive: (id: string, isActive: boolean): Promise<Result<User>> =>
      ipcRenderer.invoke('users:set-active', id, isActive)
  },
  settings: {
    getBusiness: (): Promise<Result<Business>> => ipcRenderer.invoke('settings:get-business'),
    updateBusiness: (input: BusinessInput): Promise<Result<Business>> =>
      ipcRenderer.invoke('settings:update-business', input),
    setLogo: (input: LogoInput): Promise<Result<Business>> =>
      ipcRenderer.invoke('settings:set-logo', input),
    updatePrinting: (input: PrintingSettingsInput): Promise<Result<Business>> =>
      ipcRenderer.invoke('settings:update-printing', input)
  },
  categories: {
    list: (): Promise<Result<Category[]>> => ipcRenderer.invoke('categories:list'),
    create: (input: CategoryInput): Promise<Result<Category>> =>
      ipcRenderer.invoke('categories:create', input),
    rename: (id: string, input: CategoryInput): Promise<Result<Category>> =>
      ipcRenderer.invoke('categories:rename', id, input),
    setActive: (id: string, isActive: boolean): Promise<Result<Category>> =>
      ipcRenderer.invoke('categories:set-active', id, isActive)
  },
  products: {
    list: (): Promise<Result<ProductListItem[]>> => ipcRenderer.invoke('products:list'),
    create: (input: ProductInput): Promise<Result<Product>> =>
      ipcRenderer.invoke('products:create', input),
    update: (id: string, input: ProductInput): Promise<Result<Product>> =>
      ipcRenderer.invoke('products:update', id, input),
    setActive: (id: string, isActive: boolean): Promise<Result<Product>> =>
      ipcRenderer.invoke('products:set-active', id, isActive)
  },
  tables: {
    list: (): Promise<Result<DiningTable[]>> => ipcRenderer.invoke('tables:list'),
    create: (input: TableInput): Promise<Result<DiningTable>> =>
      ipcRenderer.invoke('tables:create', input),
    update: (id: string, input: TableInput): Promise<Result<DiningTable>> =>
      ipcRenderer.invoke('tables:update', id, input),
    setActive: (id: string, isActive: boolean): Promise<Result<DiningTable>> =>
      ipcRenderer.invoke('tables:set-active', id, isActive),
    remove: (
      id: string
    ): Promise<Result<{ table: DiningTable; result: 'deleted' | 'deactivated' }>> =>
      ipcRenderer.invoke('tables:remove', id)
  },
  cash: {
    current: (): Promise<Result<CashShift | null>> => ipcRenderer.invoke('cash:current'),
    history: (): Promise<Result<CashShift[]>> => ipcRenderer.invoke('cash:history'),
    open: (input: OpenShiftInput): Promise<Result<CashShift>> =>
      ipcRenderer.invoke('cash:open', input),
    summary: (): Promise<Result<ShiftSummary>> => ipcRenderer.invoke('cash:summary'),
    close: (input: CloseShiftInput): Promise<Result<CashShift>> =>
      ipcRenderer.invoke('cash:close', input)
  },
  orders: {
    open: (): Promise<Result<OpenOrderSummary[]>> => ipcRenderer.invoke('orders:open'),
    get: (id: string): Promise<Result<OrderDetail>> => ipcRenderer.invoke('orders:get', id),
    create: (input: CreateOrderInput): Promise<Result<Order>> =>
      ipcRenderer.invoke('orders:create', input),
    addItem: (orderId: string, input: AddItemInput): Promise<Result<OrderDetail>> =>
      ipcRenderer.invoke('orders:add-item', orderId, input),
    setDeliveryFee: (orderId: string, fee: number): Promise<Result<OrderDetail>> =>
      ipcRenderer.invoke('orders:set-delivery-fee', orderId, fee),
    setQuantity: (itemId: string, quantity: number): Promise<Result<OrderDetail>> =>
      ipcRenderer.invoke('orders:set-quantity', itemId, quantity),
    setNotes: (itemId: string, notes: string | null): Promise<Result<OrderDetail>> =>
      ipcRenderer.invoke('orders:set-notes', itemId, notes),
    setLabel: (orderId: string, label: string | null): Promise<Result<OrderDetail>> =>
      ipcRenderer.invoke('orders:set-label', orderId, label),
    setDiscount: (orderId: string, input: DiscountInput): Promise<Result<OrderDetail>> =>
      ipcRenderer.invoke('orders:set-discount', orderId, input),
    removeDiscount: (orderId: string): Promise<Result<OrderDetail>> =>
      ipcRenderer.invoke('orders:remove-discount', orderId),
    setItemOptions: (itemId: string, input: ItemModifiersInput): Promise<Result<OrderDetail>> =>
      ipcRenderer.invoke('orders:set-item-options', itemId, input),
    setType: (
      orderId: string,
      type: 'COUNTER' | 'TAKEAWAY' | 'DELIVERY'
    ): Promise<Result<OrderDetail>> => ipcRenderer.invoke('orders:set-type', orderId, type),
    moveToTable: (orderId: string, tableId: string): Promise<Result<OrderDetail>> =>
      ipcRenderer.invoke('orders:move-to-table', orderId, { tableId }),
    moveItems: (
      orderId: string,
      input: MoveItemsInput
    ): Promise<Result<{ source: OrderDetail; target: OrderDetail }>> =>
      ipcRenderer.invoke('orders:move-items', orderId, input),
    cancel: (orderId: string): Promise<Result<Order>> =>
      ipcRenderer.invoke('orders:cancel', orderId),
    charge: (orderId: string, input: ChargeOrderInput): Promise<Result<OrderDetail>> =>
      ipcRenderer.invoke('orders:charge', orderId, input)
  },
  payments: {
    methods: (): Promise<Result<PaymentMethod[]>> => ipcRenderer.invoke('payments:methods')
  },
  sales: {
    recent: (): Promise<Result<PaidOrderSummary[]>> => ipcRenderer.invoke('sales:recent'),
    void: (
      orderId: string,
      input: VoidSaleInput
    ): Promise<Result<{ voided: OrderDetail; reopenedOrderId: string | null }>> =>
      ipcRenderer.invoke('sales:void', orderId, input)
  },
  printing: {
    receipt: (orderId: string): Promise<Result<void>> =>
      ipcRenderer.invoke('printing:receipt', orderId),
    preview: (orderId: string): Promise<Result<string>> =>
      ipcRenderer.invoke('printing:preview', orderId),
    printers: (): Promise<Result<string[]>> => ipcRenderer.invoke('printing:printers'),
    test: (): Promise<Result<void>> => ipcRenderer.invoke('printing:test')
  },
  modifiers: {
    list: (): Promise<Result<Modifier[]>> => ipcRenderer.invoke('modifiers:list'),
    create: (input: ModifierInput): Promise<Result<Modifier>> =>
      ipcRenderer.invoke('modifiers:create', input),
    update: (id: string, input: ModifierInput): Promise<Result<Modifier>> =>
      ipcRenderer.invoke('modifiers:update', id, input),
    setActive: (id: string, isActive: boolean): Promise<Result<Modifier>> =>
      ipcRenderer.invoke('modifiers:set-active', id, isActive)
  },
  inventory: {
    list: (): Promise<Result<InventoryItem[]>> => ipcRenderer.invoke('inventory:list'),
    movements: (productId: string): Promise<Result<InventoryMovement[]>> =>
      ipcRenderer.invoke('inventory:movements', productId),
    record: (input: RecordMovementInput): Promise<Result<InventoryItem>> =>
      ipcRenderer.invoke('inventory:record', input)
  },
  reports: {
    sales: (range: ReportRange): Promise<Result<SalesReport>> =>
      ipcRenderer.invoke('reports:sales', range)
  },
  backup: {
    overview: (): Promise<Result<BackupOverview>> => ipcRenderer.invoke('backup:overview'),
    create: (): Promise<Result<void>> => ipcRenderer.invoke('backup:create'),
    chooseDir: (): Promise<Result<string | null>> => ipcRenderer.invoke('backup:choose-dir'),
    openDir: (): Promise<Result<void>> => ipcRenderer.invoke('backup:open-dir'),
    updateSettings: (input: BackupSettingsInput): Promise<Result<Business>> =>
      ipcRenderer.invoke('backup:update-settings', input),
    restore: (input: {
      fileName: string | null
      password: string
    }): Promise<Result<{ restored: boolean }>> => ipcRenderer.invoke('backup:restore', input)
  }
}

export type Api = typeof api

contextBridge.exposeInMainWorld('api', api)
