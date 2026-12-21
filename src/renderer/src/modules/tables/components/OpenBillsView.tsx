import { useState } from 'react'
import { Link } from 'react-router'
import { Armchair, Bike, ClipboardList, Plus, ShoppingBag, Utensils } from 'lucide-react'
import { orderTypeLabels } from '@shared/labels'
import { formatMoney } from '@shared/money'
import type { CashShift, OpenOrderSummary, OrderType } from '@shared/types'
import { useCan } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import NewOrderDialog from '@renderer/modules/orders/components/NewOrderDialog'

const noOrders: OpenOrderSummary[] = []
const noShift = null as CashShift | null

const typeIcons: Record<OrderType, typeof Bike> = {
  DINE_IN: Armchair,
  COUNTER: Utensils,
  TAKEAWAY: ShoppingBag,
  DELIVERY: Bike
}

// For a place without tables (Configuración → Negocio → "Trabajar con mesas" off):
// the open bills, each with its name and type, and one button to open another.
// Who is at which table is known by the staff, not by the system.
function OpenBillsView(): React.JSX.Element {
  const openOrders = useIpcQuery(window.api.orders.open, noOrders)
  const shift = useIpcQuery(window.api.cash.current, noShift)
  const canOpenCash = useCan('cash.open')
  const [creating, setCreating] = useState(false)

  if (openOrders.status === 'loading' || shift.status === 'loading') {
    return <p className="text-slate-500">Cargando cuentas…</p>
  }
  if (openOrders.status === 'error')
    return <p className="text-red-700">Error: {openOrders.error}</p>

  // Newest first: the bill just opened is the one people look for.
  const bills = [...openOrders.data].sort((a, b) => b.openedAt.localeCompare(a.openedAt))
  const isPending = (order: OpenOrderSummary): boolean =>
    shift.data !== null && order.openedShiftId !== shift.data.id

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-brand">
          Cuentas abiertas{bills.length > 0 && ` (${bills.length})`}
        </h1>
        <Button size="lg" variant="accent" onClick={() => setCreating(true)}>
          <Plus className="h-5 w-5" aria-hidden /> Nueva cuenta
        </Button>
      </div>

      {!shift.data && (
        <div className="flex items-center justify-between rounded-2xl bg-accent-soft px-5 py-4 text-brand-dark">
          <span className="text-lg font-medium">
            La caja está cerrada: no se pueden abrir cuentas.
          </span>
          {canOpenCash && (
            <Link to="/cash" className="font-bold underline">
              Abrir caja
            </Link>
          )}
        </div>
      )}

      {bills.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-cream-dark p-12 text-center text-slate-500">
          <ClipboardList className="mx-auto h-10 w-10 text-cream-dark" aria-hidden />
          <p className="mt-2 text-lg">No hay cuentas abiertas.</p>
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4">
          {bills.map((order) => {
            const Icon = typeIcons[order.type]
            // Bills opened while tables were on keep showing their table.
            const typeText = order.tableName ?? orderTypeLabels[order.type]
            return (
              <Link
                key={order.id}
                to={`/orders/${order.id}`}
                className="flex flex-col rounded-2xl border border-cream-dark bg-white p-4 shadow-sm transition hover:border-accent hover:shadow-md"
              >
                <span className="truncate text-xl font-bold">{order.label ?? typeText}</span>
                <span className="mt-1 flex items-center gap-1.5 text-sm font-medium text-brand-dark">
                  <Icon className="h-4 w-4" aria-hidden /> {typeText}
                </span>
                <span className="mt-3 text-2xl font-bold text-brand tabular-nums">
                  {formatMoney(order.subtotal - order.discountAmount + order.deliveryFee)}
                </span>
                <span className="text-sm text-slate-500">
                  {order.itemCount} {order.itemCount === 1 ? 'producto' : 'productos'} ·{' '}
                  {order.openedByName}
                </span>
                {isPending(order) && (
                  <span className="mt-2 self-start rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-brand-dark">
                    Pendiente de un turno anterior
                  </span>
                )}
              </Link>
            )
          })}
        </div>
      )}

      {creating && <NewOrderDialog onClose={() => setCreating(false)} />}
    </div>
  )
}

export default OpenBillsView
