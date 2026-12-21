import { useCallback, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  ClipboardList,
  Plus,
  Armchair,
  CircleCheck,
  Clock,
  Lock,
  LockOpen,
  Receipt,
  TriangleAlert,
  type LucideIcon
} from 'lucide-react'
import { formatMoney } from '@shared/money'
import type { Result } from '@shared/result'
import type {
  CashShift,
  DiningTable,
  InventoryItem,
  OpenOrderSummary,
  SalesReport
} from '@shared/types'
import { useAppStore, useCan } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import { stockLevel } from '@renderer/modules/inventory/lib/stock'
import NewOrderDialog from '@renderer/modules/orders/components/NewOrderDialog'
import { presetRange } from '@renderer/modules/reports/lib/periods'

const noShift = null as CashShift | null
const noTables: DiningTable[] = []
const noOrders: OpenOrderSummary[] = []
const noInventory: InventoryItem[] = []
const noReport = null as SalesReport | null

function greeting(now: Date): string {
  const hour = now.getHours()
  if (hour < 12) return 'Buenos días'
  if (hour < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

// What a role cannot see is never requested: the main process would refuse it.
// Module-level (stable) functions: useIpcQuery reloads when its fetcher changes.
const skipReport = (): Promise<Result<SalesReport | null>> =>
  Promise.resolve({ ok: true, data: null })
const skipInventory = (): Promise<Result<InventoryItem[]>> =>
  Promise.resolve({ ok: true, data: noInventory })

function HomePage(): React.JSX.Element {
  const navigate = useNavigate()
  const session = useAppStore((state) => state.session)
  const canSeeReports = useCan('reports.view')
  const canSeeInventory = useCan('inventory.manage')
  const canSell = useCan('order.create')

  const dayEndHour = useAppStore((state) => state.business?.dayEndHour ?? 0)
  const fetchToday = useCallback(
    () => window.api.reports.sales(presetRange('today', new Date(), dayEndHour)),
    [dayEndHour]
  )
  const shift = useIpcQuery(window.api.cash.current, noShift)
  const tables = useIpcQuery(window.api.tables.list, noTables)
  const orders = useIpcQuery(window.api.orders.open, noOrders)
  const report = useIpcQuery(canSeeReports ? fetchToday : skipReport, noReport)
  const inventory = useIpcQuery(
    canSeeInventory ? window.api.inventory.list : skipInventory,
    noInventory
  )

  const activeTables = tables.data.filter((table) => table.isActive)
  const occupiedIds = new Set(orders.data.map((order) => order.tableId).filter(Boolean))
  const occupied = activeTables.filter((table) => occupiedIds.has(table.id)).length
  const lowStock = inventory.data.filter((item) => item.isActive && stockLevel(item) !== 'ok')

  // Orders without a table: eat here, pick up or delivery (NewOrderDialog).
  const [creatingOrder, setCreatingOrder] = useState(false)
  const useTables = useAppStore((state) => state.business?.useTables ?? true)

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-brand">
        {greeting(new Date())}, {session?.name}
      </h1>

      <div className={`grid gap-4 ${useTables ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        <Card
          icon={shift.data ? LockOpen : Lock}
          label="Caja"
          value={shift.data ? 'Abierta' : 'Cerrada'}
          hint={shift.data ? `Por ${shift.data.openedByName}` : 'Ábrela para empezar a vender'}
          tone={shift.data ? 'success' : 'accent'}
          to="/cash"
        />
        {useTables && (
          <Card
            icon={Armchair}
            label="Mesas ocupadas"
            value={`${occupied} de ${activeTables.length}`}
            hint={`${activeTables.length - occupied} disponibles`}
            to="/tables"
          />
        )}
        <Card
          icon={Clock}
          label="Cuentas abiertas"
          value={String(orders.data.length)}
          hint={formatMoney(orders.data.reduce((sum, order) => sum + order.subtotal, 0))}
          to="/tables"
        />
        {report.data && (
          <Card
            icon={Receipt}
            label="Ventas de hoy"
            value={formatMoney(report.data.summary.netSales)}
            hint={`${report.data.summary.salesCount} facturas hoy`}
            tone="brand"
            to="/reports"
          />
        )}
      </div>

      {canSell && (
        <section className="rounded-2xl bg-white p-5 shadow-sm">
          <h2 className="mb-4 text-lg font-bold">Vender</h2>
          <div className="flex flex-wrap gap-3">
            {useTables ? (
              <>
                <Button size="lg" variant="accent" onClick={() => navigate('/tables')}>
                  <Armchair className="h-5 w-5" aria-hidden /> Ir a mesas
                </Button>
                <Button size="lg" variant="secondary" onClick={() => setCreatingOrder(true)}>
                  <Plus className="h-5 w-5" aria-hidden /> Nuevo pedido
                </Button>
              </>
            ) : (
              <>
                <Button size="lg" variant="accent" onClick={() => setCreatingOrder(true)}>
                  <Plus className="h-5 w-5" aria-hidden /> Nueva cuenta
                </Button>
                <Button size="lg" variant="secondary" onClick={() => navigate('/tables')}>
                  <ClipboardList className="h-5 w-5" aria-hidden /> Ver cuentas abiertas
                </Button>
              </>
            )}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {report.data && (
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="mb-4 text-lg font-bold">Más vendidos hoy</h2>
            {report.data.topProducts.length === 0 ? (
              <p className="text-slate-500">Todavía no hay ventas hoy.</p>
            ) : (
              <ol className="space-y-2">
                {report.data.topProducts.slice(0, 5).map((product, index) => (
                  <li key={product.productId} className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent-soft text-sm font-bold text-brand-dark">
                      {index + 1}
                    </span>
                    <span className="flex-1">{product.name}</span>
                    <span className="font-semibold tabular-nums">{product.quantity} und.</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}

        {canSeeInventory && (
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Inventario</h2>
              <Link to="/inventory" className="font-semibold text-brand hover:underline">
                Ver todo
              </Link>
            </div>
            {lowStock.length === 0 ? (
              <p className="flex items-center gap-2 text-success">
                <CircleCheck className="h-5 w-5" aria-hidden /> Nada por debajo del mínimo.
              </p>
            ) : (
              <ul className="space-y-2">
                {lowStock.slice(0, 6).map((item) => (
                  <li key={item.id} className="flex items-center gap-3">
                    <TriangleAlert className="h-5 w-5 text-accent-dark" aria-hidden />
                    <span className="flex-1">{item.name}</span>
                    <span className="font-semibold tabular-nums">
                      {item.stock <= 0 ? 'Agotado' : `Quedan ${item.stock}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {creatingOrder && <NewOrderDialog onClose={() => setCreatingOrder(false)} />}
    </div>
  )
}

type Tone = 'default' | 'brand' | 'success' | 'accent'

const toneClasses: Record<Tone, { card: string; icon: string; hint: string }> = {
  default: { card: 'bg-white', icon: 'bg-brand-soft text-brand', hint: 'text-slate-500' },
  brand: { card: 'bg-brand text-white', icon: 'bg-white/15 text-white', hint: 'text-white/75' },
  success: { card: 'bg-white', icon: 'bg-success-soft text-success', hint: 'text-slate-500' },
  accent: { card: 'bg-white', icon: 'bg-accent-soft text-brand-dark', hint: 'text-slate-500' }
}

function Card({
  icon: Icon,
  label,
  value,
  hint,
  tone = 'default',
  to
}: {
  icon: LucideIcon
  label: string
  value: string
  hint: string
  tone?: Tone
  to: string
}): React.JSX.Element {
  const classes = toneClasses[tone]
  return (
    <Link
      to={to}
      className={`flex gap-4 rounded-2xl p-5 shadow-sm transition hover:shadow-md ${classes.card}`}
    >
      <span
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${classes.icon}`}
      >
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className={`block text-sm font-medium ${classes.hint}`}>{label}</span>
        <span className="block text-2xl font-bold tabular-nums">{value}</span>
        <span className={`block truncate text-sm ${classes.hint}`}>{hint}</span>
      </span>
    </Link>
  )
}

export default HomePage
