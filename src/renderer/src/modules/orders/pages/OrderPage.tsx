import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  ArrowLeft,
  ArrowRightLeft,
  Bike,
  CirclePlus,
  Merge,
  Split,
  Ban,
  Banknote,
  CircleCheck,
  CircleX,
  LayoutGrid,
  Minus,
  NotebookPen,
  Pencil,
  Percent,
  Plus,
  Save,
  Search,
  ShoppingBag,
  Trash2,
  Utensils,
  X
} from 'lucide-react'
import { orderTitle } from '@shared/labels'
import { formatMoney } from '@shared/money'
import type { Result } from '@shared/result'
import type { Modifier, OrderDetail, OrderItem, ProductListItem } from '@shared/types'
import { useAppStore, useCan } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import ConfirmDialog from '@renderer/components/ui/ConfirmDialog'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import { CategoryIcon, matchesSearch } from '@renderer/lib/category-icons'
import { formatDateTime } from '@renderer/lib/format'
import { stockLevel, stockLevelStyles } from '@renderer/modules/inventory/lib/stock'
import { useCategories } from '@renderer/modules/products/hooks/useCategories'
import { useProducts } from '@renderer/modules/products/hooks/useProducts'
import ChargeDialog from '../components/ChargeDialog'
import DeliveryFeeDialog from '../components/DeliveryFeeDialog'
import ItemNotesDialog from '../components/ItemNotesDialog'
import ItemOptionsDialog from '../components/ItemOptionsDialog'
import OrderNameDialog from '../components/OrderNameDialog'
import DiscountDialog from '../components/DiscountDialog'
import PrintReceiptButton from '../components/PrintReceiptButton'
import MoveItemsDialog from '../components/MoveItemsDialog'
import MoveTableDialog from '../components/MoveTableDialog'
import VoidSaleDialog from '@renderer/modules/sales/components/VoidSaleDialog'

const noOrder = null as OrderDetail | null

// A bill without a table can switch type at any time while it is open.
const orderTypeChoices = [
  { type: 'COUNTER', label: 'En el lugar', icon: Utensils },
  { type: 'TAKEAWAY', label: 'Recoger', icon: ShoppingBag },
  { type: 'DELIVERY', label: 'Domicilio', icon: Bike }
] as const
const noModifiers: Modifier[] = []
const ALL = 'all'

// CU-02 / CU-03, the screen the cashier and waiters use most: categories on the
// left, products in the middle, the bill on the right. One tap adds a product.
function OrderPage(): React.JSX.Element {
  const { orderId = '' } = useParams()
  const navigate = useNavigate()
  const fetchOrder = useCallback(() => window.api.orders.get(orderId), [orderId])
  const order = useIpcQuery(fetchOrder, noOrder)
  const products = useProducts()
  const modifiers = useIpcQuery(window.api.modifiers.list, noModifiers)
  const categories = useCategories()
  const business = useAppStore((state) => state.business)
  const useTables = business?.useTables ?? true
  const canCancel = useCan('order.cancel')
  const canCharge = useCan('order.charge')
  const canDiscount = useCan('order.discount')

  const [categoryId, setCategoryId] = useState<string>(ALL)
  const [search, setSearch] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editingNotes, setEditingNotes] = useState<OrderItem | null>(null)
  const [editingOptions, setEditingOptions] = useState<OrderItem | null>(null)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [charging, setCharging] = useState(false)
  const [naming, setNaming] = useState(false)
  const [discounting, setDiscounting] = useState(false)
  const [voiding, setVoiding] = useState(false)
  const [editingFee, setEditingFee] = useState(false)
  const [movingTable, setMovingTable] = useState(false)
  const [splitting, setSplitting] = useState(false)
  const [moved, setMoved] = useState<{ text: string; sourceId: string; targetId: string } | null>(
    null
  )

  const activeCategories = useMemo(
    () => categories.data.filter((category) => category.isActive),
    [categories.data]
  )
  const sellable = useMemo(() => {
    const active = new Set(activeCategories.map((category) => category.id))
    return products.data.filter((product) => product.isActive && active.has(product.categoryId))
  }, [products.data, activeCategories])
  const productsById = useMemo(
    () => new Map(products.data.map((product) => [product.id, product])),
    [products.data]
  )

  // Active options offered for a product's category (extras and indications).
  const optionsFor = (categoryId: string | undefined): Modifier[] =>
    categoryId
      ? modifiers.data.filter(
          (modifier) => modifier.isActive && modifier.categoryIds.includes(categoryId)
        )
      : []

  // Every change answers with the updated bill, so the screen uses it directly.
  const apply = async (call: Promise<Result<OrderDetail>>): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await call
    setBusy(false)
    if (result.ok) order.setData(result.data)
    else setError(result.error)
  }

  if ([order, products, categories].some((query) => query.status === 'loading')) {
    return <p className="text-slate-500">Cargando cuenta…</p>
  }
  const failed = [order, products, categories].find((query) => query.status === 'error')
  if (failed || !order.data) return <p className="text-red-700">Error: {failed?.error}</p>

  const bill = order.data
  const isOpen = bill.status === 'OPEN'
  const term = search.trim()
  // Searching looks in every category: by name, code (SKU) or category name.
  const visibleProducts = term
    ? sellable.filter(
        (product) =>
          matchesSearch(product.name, term) ||
          matchesSearch(product.sku ?? '', term) ||
          matchesSearch(product.categoryName, term)
      )
    : sellable.filter((product) => categoryId === ALL || product.categoryId === categoryId)
  const itemCount = bill.items.reduce((sum, item) => sum + item.quantity, 0)
  const extrasAtCharge = Boolean(business?.taxEnabled || business?.tipEnabled)

  const cancelOrder = async (): Promise<void> => {
    const result = await window.api.orders.cancel(bill.id)
    if (!result.ok) {
      setConfirmCancel(false)
      setError(result.error)
      return
    }
    navigate('/tables')
  }

  return (
    <div className="-m-6 flex h-[calc(100%+3rem)]">
      {/* Categories */}
      <nav className="flex w-48 shrink-0 flex-col gap-1.5 overflow-y-auto border-r border-cream-dark bg-white p-3">
        <CategoryButton
          icon={<LayoutGrid className="h-5 w-5 shrink-0" aria-hidden />}
          label="Todos"
          active={!term && categoryId === ALL}
          onClick={() => {
            setSearch('')
            setCategoryId(ALL)
          }}
        />
        {activeCategories.map((category) => (
          <CategoryButton
            key={category.id}
            icon={<CategoryIcon name={category.name} className="h-5 w-5 shrink-0" aria-hidden />}
            label={category.name}
            active={!term && categoryId === category.id}
            onClick={() => {
              setSearch('')
              setCategoryId(category.id)
            }}
          />
        ))}
      </nav>

      {/* Products */}
      <section className="flex min-w-0 flex-1 flex-col p-5">
        <label className="relative mb-4 block">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-slate-400"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar producto, código o categoría…"
            className="w-full rounded-xl border border-cream-dark bg-white py-3 pr-4 pl-12 text-lg outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
        </label>

        <div className="grid flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-3 overflow-y-auto pb-2">
          {visibleProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              disabled={!isOpen || busy}
              onAdd={() => apply(window.api.orders.addItem(bill.id, { productId: product.id }))}
            />
          ))}
          {visibleProducts.length === 0 && (
            <p className="col-span-full py-10 text-center text-slate-500">
              {term
                ? `Nada coincide con "${term}".`
                : 'No hay productos activos en esta categoría.'}
            </p>
          )}
        </div>
      </section>

      {/* Bill */}
      <aside className="flex w-[360px] shrink-0 flex-col border-l border-cream-dark bg-white">
        <header className="border-b border-cream-dark p-5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('/tables')}
              className="flex items-center gap-1 font-medium text-slate-500 hover:text-brand"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden /> {useTables ? 'Mesas' : 'Cuentas'}
            </button>
            {isOpen && canCancel && (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="flex items-center gap-1 text-sm font-medium text-red-700 hover:underline"
              >
                <X className="h-4 w-4" aria-hidden /> Cancelar cuenta
              </button>
            )}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <h1 className="text-2xl font-bold text-brand">{orderTitle(bill)}</h1>
            {isOpen && (
              <button
                type="button"
                onClick={() => setNaming(true)}
                title={bill.label ? 'Cambiar nombre' : 'Ponerle nombre'}
                aria-label={bill.label ? 'Cambiar nombre' : 'Ponerle nombre'}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-slate-500 hover:bg-cream hover:text-brand"
              >
                <Pencil className="h-4 w-4" aria-hidden />
                {bill.label ? '' : 'Nombre'}
              </button>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Abierta por {bill.openedByName} · {itemCount}{' '}
            {itemCount === 1 ? 'producto' : 'productos'}
          </p>
          {isOpen && (bill.type !== 'DINE_IN' || !useTables) && (
            <div
              className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-cream p-1"
              role="group"
              aria-label="Tipo de pedido"
            >
              {orderTypeChoices.map(({ type, label, icon: Icon }) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={bill.type === type}
                  disabled={busy}
                  onClick={() => apply(window.api.orders.setType(bill.id, type))}
                  className={`flex items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-xs font-semibold ${
                    bill.type === type
                      ? 'bg-white text-brand shadow-sm'
                      : 'text-slate-600 hover:text-brand'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden /> {label}
                </button>
              ))}
            </div>
          )}
          {isOpen && bill.items.length > 0 && (
            <div className="mt-2 flex gap-2">
              {bill.type === 'DINE_IN' && useTables && (
                <button
                  type="button"
                  onClick={() => setMovingTable(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-cream px-3 py-2 text-sm font-semibold text-brand hover:bg-cream-dark"
                >
                  <ArrowRightLeft className="h-4 w-4" aria-hidden /> Cambiar de mesa
                </button>
              )}
              <button
                type="button"
                onClick={() => setSplitting(true)}
                className="flex items-center gap-1.5 rounded-lg bg-cream px-3 py-2 text-sm font-semibold text-brand hover:bg-cream-dark"
              >
                <Split className="h-4 w-4" aria-hidden /> Dividir cuenta
              </button>
            </div>
          )}
          {moved?.sourceId === bill.id && (
            <p className="mt-2 rounded-lg bg-success-soft px-3 py-1.5 text-sm text-success">
              {moved.text}{' '}
              <Link to={`/orders/${moved.targetId}`} className="font-semibold underline">
                Ver esa cuenta
              </Link>
            </p>
          )}
          {!isOpen && <StatusBanner bill={bill} />}
        </header>

        {error && <p className="mx-5 mt-4 rounded-xl bg-red-50 px-4 py-3 text-red-700">{error}</p>}

        <ul className="flex-1 divide-y divide-cream-dark overflow-y-auto">
          {bill.items.length === 0 && (
            <li className="p-10 text-center text-slate-500">Toca un producto para agregarlo.</li>
          )}
          {bill.items.map((item) => {
            const product = productsById.get(item.productId)
            const categoryName = product?.categoryName ?? ''
            return (
              <li key={item.id} className="flex gap-3 px-5 py-3">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-brand">
                  <CategoryIcon name={categoryName} className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="leading-tight font-semibold">{item.productName}</span>
                    <span className="font-bold whitespace-nowrap tabular-nums">
                      {formatMoney(item.lineTotal)}
                    </span>
                  </div>
                  <div className="text-sm text-slate-500 tabular-nums">
                    {formatMoney(item.unitPrice)} c/u
                  </div>
                  {item.modifiers.map((modifier, index) => (
                    <div key={index} className="text-sm text-brand-dark">
                      {modifier.price > 0
                        ? `+ ${modifier.name} ${formatMoney(modifier.price)}`
                        : modifier.name}
                    </div>
                  ))}
                  {item.notes && <div className="text-sm text-brand italic">{item.notes}</div>}
                  {isOpen && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <IconButton
                        label="Quitar uno"
                        disabled={busy || !canCancel}
                        onClick={() =>
                          apply(window.api.orders.setQuantity(item.id, item.quantity - 1))
                        }
                      >
                        <Minus className="h-4 w-4" aria-hidden />
                      </IconButton>
                      <span className="w-8 text-center text-lg font-bold tabular-nums">
                        {item.quantity}
                      </span>
                      <IconButton
                        label="Agregar uno"
                        disabled={busy}
                        onClick={() =>
                          apply(window.api.orders.setQuantity(item.id, item.quantity + 1))
                        }
                      >
                        <Plus className="h-4 w-4" aria-hidden />
                      </IconButton>
                      <button
                        type="button"
                        onClick={() => setEditingOptions(item)}
                        className="flex h-10 items-center gap-1 rounded-lg bg-cream px-2.5 text-sm font-semibold text-brand hover:bg-cream-dark"
                      >
                        <CirclePlus className="h-4 w-4" aria-hidden /> Adiciones
                      </button>
                      <IconButton
                        label={item.notes ? 'Editar nota' : 'Agregar nota'}
                        onClick={() => setEditingNotes(item)}
                      >
                        <NotebookPen className="h-4 w-4" aria-hidden />
                      </IconButton>
                      <IconButton
                        label="Quitar producto"
                        disabled={busy || !canCancel}
                        danger
                        onClick={() => apply(window.api.orders.setQuantity(item.id, 0))}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </IconButton>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>

        <footer className="space-y-3 border-t border-cream-dark p-5">
          {bill.status === 'PAID' || bill.status === 'VOIDED' ? (
            <PaidSummary bill={bill} />
          ) : (
            <>
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatMoney(bill.subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                {isOpen && canDiscount ? (
                  <button
                    type="button"
                    onClick={() => setDiscounting(true)}
                    disabled={bill.items.length === 0}
                    className="flex items-center gap-1 font-medium text-brand hover:underline disabled:opacity-40"
                  >
                    <Percent className="h-4 w-4" aria-hidden />
                    {bill.discountType ? 'Descuento' : 'Agregar descuento'}
                  </button>
                ) : (
                  <span>Descuento</span>
                )}
                <span className="tabular-nums">
                  {bill.discountAmount > 0
                    ? `-${formatMoney(bill.discountAmount)}`
                    : formatMoney(0)}
                </span>
              </div>
              {bill.discountReason && (
                <p className="-mt-2 text-right text-sm text-slate-500 italic">
                  {bill.discountReason}
                </p>
              )}
              {bill.type === 'DELIVERY' && (
                <div className="flex items-center justify-between text-slate-600">
                  {isOpen ? (
                    <button
                      type="button"
                      onClick={() => setEditingFee(true)}
                      className={`flex items-center gap-1 font-medium hover:underline ${
                        bill.deliveryFee > 0 ? 'text-brand' : 'text-accent-dark'
                      }`}
                    >
                      <Bike className="h-4 w-4" aria-hidden />
                      {bill.deliveryFee > 0 ? 'Domicilio' : 'Poner valor del domicilio'}
                    </button>
                  ) : (
                    <span>Domicilio</span>
                  )}
                  <span className="tabular-nums">{formatMoney(bill.deliveryFee)}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between text-3xl font-bold text-brand">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatMoney(bill.subtotal - bill.discountAmount + bill.deliveryFee)}
                </span>
              </div>
              {extrasAtCharge && (
                <p className="text-sm text-slate-500">IVA y propina se calculan al cobrar.</p>
              )}
            </>
          )}

          {isOpen && (
            <div className="grid grid-cols-2 gap-3">
              <Button
                size="lg"
                variant="secondary"
                onClick={() => navigate('/tables')}
                title="El pedido ya está guardado."
              >
                <Save className="h-5 w-5" aria-hidden /> Guardar
              </Button>
              {canCharge ? (
                <Button
                  size="lg"
                  variant="accent"
                  disabled={busy || bill.items.length === 0}
                  onClick={() => setCharging(true)}
                >
                  <Banknote className="h-5 w-5" aria-hidden /> Cobrar
                </Button>
              ) : (
                <p className="self-center text-center text-sm text-slate-500">
                  Un cajero cobra esta cuenta.
                </p>
              )}
            </div>
          )}

          {(bill.status === 'PAID' || bill.status === 'VOIDED') && (
            <>
              {canCharge && (
                <div className={bill.status === 'PAID' ? 'grid grid-cols-2 gap-3' : ''}>
                  <PrintReceiptButton
                    orderId={bill.id}
                    printed={bill.printCount > 0}
                    onPrinted={order.reload}
                  />
                  {bill.status === 'PAID' && (
                    <Button variant="danger" onClick={() => setVoiding(true)}>
                      <Ban className="h-5 w-5" aria-hidden /> Anular venta
                    </Button>
                  )}
                </div>
              )}
              <Button size="lg" className="w-full" onClick={() => navigate('/tables')}>
                {useTables ? 'Volver a mesas' : 'Volver a cuentas'}
              </Button>
            </>
          )}
        </footer>
      </aside>

      {charging && (
        <ChargeDialog
          order={bill}
          onClose={() => setCharging(false)}
          onCharged={(charged) => {
            order.setData(charged)
            setCharging(false)
          }}
        />
      )}

      {editingFee && (
        <DeliveryFeeDialog
          order={bill}
          onClose={() => setEditingFee(false)}
          onSaved={(updated) => {
            order.setData(updated)
            setEditingFee(false)
          }}
        />
      )}

      {movingTable && (
        <MoveTableDialog
          order={bill}
          onClose={() => setMovingTable(false)}
          onMoved={(updated) => {
            order.setData(updated)
            setMovingTable(false)
          }}
        />
      )}

      {splitting && (
        <MoveItemsDialog
          order={bill}
          onClose={() => setSplitting(false)}
          onMoved={({ source, target }) => {
            setSplitting(false)
            // Everything moved: the bills were joined, so go to the one that remains.
            if (source.status !== 'OPEN') {
              navigate(`/orders/${target.id}`)
              return
            }
            order.setData(source)
            setMoved({
              text: `Productos pasados a ${orderTitle(target)}.`,
              sourceId: source.id,
              targetId: target.id
            })
          }}
        />
      )}

      {voiding && (
        <VoidSaleDialog
          sale={bill}
          onClose={() => setVoiding(false)}
          onVoided={({ voided, reopenedOrderId }) => {
            setVoiding(false)
            if (reopenedOrderId) navigate(`/orders/${reopenedOrderId}`)
            else order.setData(voided)
          }}
        />
      )}

      {discounting && (
        <DiscountDialog
          order={bill}
          onClose={() => setDiscounting(false)}
          onSaved={(updated) => {
            order.setData(updated)
            setDiscounting(false)
          }}
        />
      )}

      {naming && (
        <OrderNameDialog
          title={bill.label ? 'Cambiar nombre' : 'Ponerle nombre'}
          confirmLabel="Guardar"
          initialName={bill.label}
          onClose={() => setNaming(false)}
          onSubmit={async (name) => {
            const result = await window.api.orders.setLabel(bill.id, name)
            if (!result.ok) return result.error
            order.setData(result.data)
            setNaming(false)
            return null
          }}
        />
      )}

      {editingOptions && (
        <ItemOptionsDialog
          item={editingOptions}
          options={optionsFor(
            editingOptions.productId
              ? productsById.get(editingOptions.productId)?.categoryId
              : undefined
          )}
          onClose={() => setEditingOptions(null)}
          onSave={async (input) => {
            await apply(window.api.orders.setItemOptions(editingOptions.id, input))
            setEditingOptions(null)
          }}
        />
      )}

      {editingNotes && (
        <ItemNotesDialog
          item={editingNotes}
          onClose={() => setEditingNotes(null)}
          onSave={async (notes) => {
            await apply(window.api.orders.setNotes(editingNotes.id, notes))
            setEditingNotes(null)
          }}
        />
      )}

      {confirmCancel && (
        <ConfirmDialog
          title="Cancelar cuenta"
          message={
            <>
              Se cancelará <strong>{orderTitle(bill)}</strong> por{' '}
              <strong>{formatMoney(bill.subtotal)}</strong> sin cobrarla. Quedará registrado quién
              la canceló.
            </>
          }
          confirmLabel="Sí, cancelar cuenta"
          danger
          onConfirm={cancelOrder}
          onClose={() => setConfirmCancel(false)}
        />
      )}
    </div>
  )
}

function CategoryButton({
  icon,
  label,
  active,
  onClick
}: {
  icon: React.ReactNode
  label: string
  active: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left font-semibold transition-colors ${
        active ? 'bg-accent text-brand-dark' : 'text-slate-700 hover:bg-cream'
      }`}
    >
      {icon}
      <span className="leading-tight">{label}</span>
    </button>
  )
}

function ProductCard({
  product,
  disabled,
  onAdd
}: {
  product: ProductListItem
  disabled: boolean
  onAdd: () => void
}): React.JSX.Element {
  const level = product.trackInventory ? stockLevel(product) : 'ok'
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onAdd}
      className="relative flex min-h-44 flex-col items-center rounded-2xl border border-cream-dark bg-white px-3 pt-4 pb-14 text-center shadow-sm transition hover:border-accent hover:shadow-md active:scale-95 disabled:opacity-50"
    >
      <CategoryIcon
        name={product.categoryName}
        className="h-9 w-9 text-brand"
        strokeWidth={1.5}
        aria-hidden
      />
      <span className="mt-2 leading-tight font-semibold">{product.name}</span>
      <span className="mt-1 text-lg font-bold text-brand tabular-nums">
        {formatMoney(product.price)}
      </span>
      {/* RN-29: a warning only; selling is still allowed. */}
      {level !== 'ok' && (
        <span
          className={`absolute bottom-4 left-3 rounded-full px-2 py-0.5 text-xs font-semibold ${stockLevelStyles[level]}`}
        >
          {product.stock <= 0 ? 'Agotado' : `Quedan ${product.stock}`}
        </span>
      )}
      <span className="absolute right-3 bottom-3 flex h-8 w-8 items-center justify-center rounded-full bg-brand text-white">
        <Plus className="h-5 w-5" aria-hidden />
      </span>
    </button>
  )
}

// Cobrada, cancelada o anulada, with text + icon + color. A voided sale says why,
// who voided it and, if it was reopened, links to the new bill.
function StatusBanner({ bill }: { bill: OrderDetail }): React.JSX.Element {
  if (bill.status === 'PAID') {
    return (
      <p className="mt-2 flex items-center gap-2 rounded-lg bg-success-soft px-3 py-2 font-semibold text-success">
        <CircleCheck className="h-5 w-5" aria-hidden /> Cuenta cobrada
      </p>
    )
  }
  if (bill.status === 'CANCELLED' && bill.mergedInto) {
    return (
      <div className="mt-2 rounded-lg bg-cream px-3 py-2 text-brand-dark">
        <p className="flex items-center gap-2 font-semibold">
          <Merge className="h-5 w-5" aria-hidden /> Cuenta unida a otra
        </p>
        <Link to={`/orders/${bill.mergedInto}`} className="text-sm font-semibold underline">
          Ver la cuenta donde quedaron los productos
        </Link>
      </div>
    )
  }
  if (bill.status === 'CANCELLED') {
    return (
      <p className="mt-2 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 font-semibold text-red-700">
        <CircleX className="h-5 w-5" aria-hidden /> Cuenta cancelada
      </p>
    )
  }
  return (
    <div className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-red-800">
      <p className="flex items-center gap-2 font-semibold">
        <Ban className="h-5 w-5" aria-hidden /> Venta anulada
      </p>
      <p className="text-sm">
        {bill.voidReason} · por {bill.voidedByName}
        {bill.voidedAt && ` · ${formatDateTime(bill.voidedAt)}`}
      </p>
      {bill.reopenedAs && (
        <Link to={`/orders/${bill.reopenedAs}`} className="text-sm font-semibold underline">
          Ver la cuenta reabierta
        </Link>
      )}
    </div>
  )
}

// What was charged, read from the order itself (frozen at charge time, RN-33).
function PaidSummary({ bill }: { bill: OrderDetail }): React.JSX.Element {
  const change = bill.payments.reduce((sum, payment) => sum + payment.changeAmount, 0)
  return (
    <dl className="space-y-1">
      <SummaryLine label="Subtotal" value={bill.subtotal} />
      {bill.discountAmount > 0 && <SummaryLine label="Descuento" value={-bill.discountAmount} />}
      {bill.taxAmount > 0 && <SummaryLine label="IVA" value={bill.taxAmount} />}
      {bill.tipAmount > 0 && <SummaryLine label="Propina" value={bill.tipAmount} />}
      {bill.deliveryFee > 0 && <SummaryLine label="Domicilio" value={bill.deliveryFee} />}
      <div className="flex justify-between text-3xl font-bold text-brand">
        <dt>Total</dt>
        <dd className="tabular-nums">{formatMoney(bill.total)}</dd>
      </div>
      <div className="border-t border-cream-dark pt-2">
        {bill.payments.map((payment) => (
          <SummaryLine
            key={payment.id}
            label={
              payment.refundOf
                ? `Devolución ${payment.methodName}`
                : payment.receivedAmount
                  ? `${payment.methodName} (recibido)`
                  : payment.methodName
            }
            value={payment.receivedAmount ?? payment.amount}
          />
        ))}
        {change > 0 && (
          <div className="mt-1 flex justify-between text-xl font-bold text-success">
            <dt>Vueltas</dt>
            <dd className="tabular-nums">{formatMoney(change)}</dd>
          </div>
        )}
      </div>
      <p className="text-sm text-slate-500">Factura N.º {bill.receiptNumber}</p>
    </dl>
  )
}

function SummaryLine({ label, value }: { label: string; value: number }): React.JSX.Element {
  return (
    <div className="flex justify-between text-slate-600">
      <dt>{label}</dt>
      <dd className="tabular-nums">{formatMoney(value)}</dd>
    </div>
  )
}

function IconButton({
  label,
  disabled = false,
  danger = false,
  onClick,
  children
}: {
  label: string
  disabled?: boolean
  danger?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-10 w-10 items-center justify-center rounded-lg transition-colors disabled:opacity-40 ${
        danger ? 'text-red-600 hover:bg-red-50' : 'bg-cream text-brand-dark hover:bg-cream-dark'
      }`}
    >
      {children}
    </button>
  )
}

export default OrderPage
