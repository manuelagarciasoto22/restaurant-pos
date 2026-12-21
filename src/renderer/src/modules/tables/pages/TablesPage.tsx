import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Armchair, CircleCheck, Clock, MapPin, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { orderTypeLabels } from '@shared/labels'
import { formatMoney } from '@shared/money'
import type { CashShift, DiningTable, OpenOrderSummary, OrderType } from '@shared/types'
import { useAppStore, useCan } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import ConfirmDialog from '@renderer/components/ui/ConfirmDialog'
import { inputClass } from '@renderer/components/ui/Field'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import NewOrderDialog from '@renderer/modules/orders/components/NewOrderDialog'
import TableFormDialog from '@renderer/modules/settings/components/TableFormDialog'
import OpenBillsView from '../components/OpenBillsView'
import { useTables } from '../hooks/useTables'

const noOrders: OpenOrderSummary[] = []
const noShift = null as CashShift | null

type Filter = 'all' | 'free' | 'occupied'
const filterLabels: Record<Filter, string> = {
  all: 'Todas',
  free: 'Disponibles',
  occupied: 'Ocupadas'
}

// The waiters' main screen. A table is occupied while it has an open bill (RN-12):
// the state is calculated from the orders, never stored on the table. Occupied is
// not the same as charged: a charged bill frees the table.
// "Trabajar con mesas" off (a bar): the same menu entry shows the open bills.
function TablesPage(): React.JSX.Element {
  const useTables = useAppStore((state) => state.business?.useTables ?? true)
  return useTables ? <TablesView /> : <OpenBillsView />
}

function TablesView(): React.JSX.Element {
  const navigate = useNavigate()
  const tables = useTables()
  const openOrders = useIpcQuery(window.api.orders.open, noOrders)
  const shift = useIpcQuery(window.api.cash.current, noShift)
  const canOpenCash = useCan('cash.open')
  // Adding and removing tables here is for whoever can manage them (administrator).
  const canManage = useCan('tables.manage')
  const [filter, setFilter] = useState<Filter>('all')
  // null = every zone.
  const [zone, setZone] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // null = closed, 'new' = adding, a table = editing that one.
  const [editing, setEditing] = useState<DiningTable | 'new' | null>(null)
  const [removing, setRemoving] = useState<DiningTable | null>(null)
  // Orders without a table: eat here, pick up or delivery (NewOrderDialog).
  const [creatingOrder, setCreatingOrder] = useState(false)

  if ([tables, openOrders, shift].some((query) => query.status === 'loading')) {
    return <p className="text-slate-500">Cargando mesas…</p>
  }
  const failed = [tables, openOrders, shift].find((query) => query.status === 'error')
  if (failed) return <p className="text-red-700">Error: {failed.error}</p>

  const ordersByTable = new Map<string, OpenOrderSummary[]>()
  for (const order of openOrders.data) {
    if (!order.tableId) continue
    ordersByTable.set(order.tableId, [...(ordersByTable.get(order.tableId) ?? []), order])
  }
  const ordersWithoutTable = openOrders.data.filter((order) => !order.tableId)
  const activeTables = tables.data.filter((table) => table.isActive)
  const isOccupied = (table: DiningTable): boolean => ordersByTable.has(table.id)
  // Zones in the order of their first table; tables without a zone go last.
  const zones = [...new Set(activeTables.map((table) => table.zone).filter((z) => z !== null))]
  const zoneFilter = zone !== null && zones.includes(zone) ? zone : null
  const visibleTables = activeTables.filter(
    (table) =>
      (filter === 'all' || (filter === 'occupied') === isOccupied(table)) &&
      (zoneFilter === null || table.zone === zoneFilter)
  )
  const groups =
    zones.length === 0 || zoneFilter !== null
      ? [{ name: zoneFilter, tables: visibleTables }]
      : [
          ...zones.map((name) => ({
            name,
            tables: visibleTables.filter((table) => table.zone === name)
          })),
          { name: 'Sin zona', tables: visibleTables.filter((table) => table.zone === null) }
        ].filter((group) => group.tables.length > 0)
  const selected = activeTables.find((table) => table.id === selectedId) ?? null
  // RN-08: bills opened in an earlier shift are "pending" but work like any other.
  const isPending = (order: OpenOrderSummary): boolean =>
    shift.data !== null && order.openedShiftId !== shift.data.id

  const openNewOrder = async (
    type: OrderType,
    tableId: string | null,
    label: string | null = null
  ): Promise<void> => {
    setError(null)
    const result = await window.api.orders.create({ type, tableId, label })
    if (!result.ok) {
      setError(result.error)
      return
    }
    navigate(`/orders/${result.data.id}`)
  }

  const removeTable = async (table: DiningTable): Promise<void> => {
    setError(null)
    setNotice(null)
    const result = await window.api.tables.remove(table.id)
    setRemoving(null)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setSelectedId(null)
    setNotice(
      result.data.result === 'deleted'
        ? `"${table.name}" se quitó.`
        : `"${table.name}" se ocultó porque tiene ventas registradas. Puedes volver a activarla en Configuración → Mesas.`
    )
    await tables.reload()
  }

  const count = (f: Filter): number =>
    activeTables.filter((table) => f === 'all' || (f === 'occupied') === isOccupied(table)).length

  return (
    <div className="-m-6 flex h-[calc(100%+3rem)]">
      <div className="min-w-0 flex-1 space-y-6 overflow-y-auto p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-bold text-brand">Mesas</h1>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar mesas">
            {(Object.keys(filterLabels) as Filter[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                aria-pressed={filter === key}
                className={`rounded-xl px-4 py-2 font-semibold ${
                  filter === key
                    ? 'bg-accent text-brand-dark'
                    : 'bg-white text-slate-700 ring-1 ring-cream-dark'
                }`}
              >
                {filterLabels[key]} ({count(key)})
              </button>
            ))}
            {canManage && (
              <Button onClick={() => setEditing('new')}>
                <Plus className="h-5 w-5" aria-hidden /> Agregar mesa
              </Button>
            )}
          </div>
        </div>

        {zones.length > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Zonas">
            {[null, ...zones].map((name) => (
              <button
                key={name ?? 'all'}
                type="button"
                onClick={() => setZone(name)}
                aria-pressed={zoneFilter === name}
                className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold ${
                  zoneFilter === name
                    ? 'bg-brand text-white'
                    : 'bg-white text-slate-700 ring-1 ring-cream-dark'
                }`}
              >
                <MapPin className="h-4 w-4" aria-hidden />
                {name ?? 'Todas las zonas'}
              </button>
            ))}
          </div>
        )}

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

        {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-red-700">{error}</p>}
        {notice && <p className="rounded-xl bg-success-soft px-4 py-3 text-success">{notice}</p>}

        {activeTables.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-cream-dark p-10 text-center text-slate-500">
            Todavía no hay mesas.
            {canManage && (
              <div className="mt-4">
                <Button variant="accent" onClick={() => setEditing('new')}>
                  <Plus className="h-5 w-5" aria-hidden /> Agregar la primera mesa
                </Button>
              </div>
            )}
          </div>
        ) : (
          groups.map((group) => (
            <section key={group.name ?? 'all'}>
              {groups.length > 1 && (
                <h2 className="mb-3 text-lg font-bold text-brand">{group.name}</h2>
              )}
              <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4">
                {group.tables.map((table) => {
                  const tableOrders = ordersByTable.get(table.id) ?? []
                  const occupied = tableOrders.length > 0
                  const total = tableOrders.reduce((sum, order) => sum + order.subtotal, 0)
                  return (
                    <button
                      key={table.id}
                      type="button"
                      onClick={() => setSelectedId(table.id)}
                      aria-pressed={selectedId === table.id}
                      className={`flex aspect-square flex-col items-center justify-center rounded-2xl border-2 p-3 shadow-sm transition hover:shadow-md active:scale-95 ${
                        occupied ? 'bg-accent-soft' : 'bg-white'
                      } ${selectedId === table.id ? 'border-accent ring-4 ring-accent/30' : 'border-cream-dark'}`}
                    >
                      <Armchair className="h-8 w-8 text-brand" strokeWidth={1.5} aria-hidden />
                      <span className="mt-1 text-xl font-bold">{table.name}</span>
                      {table.capacity && (
                        <span className="text-sm text-slate-500">{table.capacity} personas</span>
                      )}
                      {occupied ? (
                        <>
                          <span className="mt-2 flex items-center gap-1 text-sm font-semibold text-brand-dark">
                            <Clock className="h-4 w-4" aria-hidden /> Ocupada
                          </span>
                          <span className="font-bold tabular-nums">{formatMoney(total)}</span>
                        </>
                      ) : (
                        <span className="mt-2 flex items-center gap-1 text-sm font-semibold text-success">
                          <CircleCheck className="h-4 w-4" aria-hidden /> Disponible
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </section>
          ))
        )}
        {activeTables.length > 0 && visibleTables.length === 0 && (
          <p className="text-slate-500">No hay mesas con este filtro.</p>
        )}

        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-brand">Sin mesa</h2>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setCreatingOrder(true)}>
                <Plus className="h-5 w-5" aria-hidden /> Nuevo pedido
              </Button>
            </div>
          </div>
          {ordersWithoutTable.length === 0 ? (
            <p className="text-slate-500">No hay cuentas sin mesa abiertas.</p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
              {ordersWithoutTable.map((order) => (
                <OrderCard key={order.id} order={order} pending={isPending(order)} />
              ))}
            </div>
          )}
        </section>
      </div>

      <aside className="flex w-[340px] shrink-0 flex-col border-l border-cream-dark bg-white p-5">
        {selected ? (
          <TablePanel
            table={selected}
            orders={ordersByTable.get(selected.id) ?? []}
            isPending={isPending}
            onNewOrder={(label) => openNewOrder('DINE_IN', selected.id, label)}
            canManage={canManage}
            onEdit={() => setEditing(selected)}
            onRemove={() => setRemoving(selected)}
          />
        ) : (
          <div className="m-auto text-center text-slate-500">
            <Armchair className="mx-auto h-10 w-10 text-cream-dark" aria-hidden />
            <p className="mt-2">Toca una mesa para ver su cuenta.</p>
          </div>
        )}
      </aside>

      {editing && (
        <TableFormDialog
          table={editing === 'new' ? undefined : editing}
          zones={zones}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setNotice(editing === 'new' ? 'Mesa agregada.' : 'Mesa actualizada.')
            setEditing(null)
            await tables.reload()
          }}
        />
      )}

      {creatingOrder && <NewOrderDialog onClose={() => setCreatingOrder(false)} />}

      {removing && (
        <ConfirmDialog
          title={`Quitar ${removing.name}`}
          message={
            <>
              <strong>{removing.name}</strong> dejará de aparecer en la pantalla de mesas. Si ya
              tiene ventas registradas solo se oculta, para que sus facturas sigan diciendo en qué
              mesa fueron; se puede volver a activar en Configuración → Mesas.
            </>
          }
          confirmLabel="Sí, quitar mesa"
          danger
          onConfirm={() => removeTable(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </div>
  )
}

// The selected table: its bills (RN-11: there can be several) and the actions.
function TablePanel({
  table,
  orders,
  isPending,
  onNewOrder,
  canManage,
  onEdit,
  onRemove
}: {
  table: DiningTable
  orders: OpenOrderSummary[]
  isPending: (order: OpenOrderSummary) => boolean
  onNewOrder: (label: string | null) => void
  canManage: boolean
  onEdit: () => void
  onRemove: () => void
}): React.JSX.Element {
  const navigate = useNavigate()
  const [label, setLabel] = useState('')

  return (
    <div className="flex h-full flex-col">
      <h2 className="text-2xl font-bold text-brand">{table.name}</h2>
      <p className="flex items-center gap-1 text-slate-500">
        <Users className="h-4 w-4" aria-hidden />
        {table.capacity ? `${table.capacity} personas` : 'Sin capacidad definida'}
      </p>
      {table.zone && (
        <p className="flex items-center gap-1 text-slate-500">
          <MapPin className="h-4 w-4" aria-hidden /> {table.zone}
        </p>
      )}
      {canManage && (
        <div className="mt-3 flex gap-2">
          <Button variant="secondary" onClick={onEdit}>
            <Pencil className="h-4 w-4" aria-hidden /> Editar
          </Button>
          <Button
            variant="danger"
            onClick={onRemove}
            disabled={orders.length > 0}
            title={orders.length > 0 ? 'Tiene cuentas abiertas' : undefined}
          >
            <Trash2 className="h-4 w-4" aria-hidden /> Quitar mesa
          </Button>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="mt-6 space-y-3">
          <p className="flex items-center gap-2 font-semibold text-success">
            <CircleCheck className="h-5 w-5" aria-hidden /> Disponible
          </p>
          <Button size="lg" variant="accent" className="w-full" onClick={() => onNewOrder(null)}>
            <Plus className="h-5 w-5" aria-hidden /> Abrir cuenta
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-5 flex-1 space-y-3 overflow-y-auto">
            {orders.map((order) => (
              <OrderCard key={order.id} order={order} pending={isPending(order)} />
            ))}
          </div>

          <div className="mt-4 space-y-3 border-t border-cream-dark pt-4">
            {orders.length === 1 && (
              <Button
                size="lg"
                variant="accent"
                className="w-full"
                onClick={() => navigate(`/orders/${orders[0].id}`)}
              >
                <Plus className="h-5 w-5" aria-hidden /> Agregar pedido
              </Button>
            )}
            <form
              onSubmit={(event) => {
                event.preventDefault()
                onNewOrder(label.trim() || null)
              }}
              className="space-y-2"
            >
              <label htmlFor="new-order-label" className="block text-sm font-medium text-slate-600">
                Cuenta separada (nombre opcional)
              </label>
              <div className="flex gap-2">
                <input
                  id="new-order-label"
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="Juan, Cuenta 2…"
                  maxLength={30}
                  className={inputClass}
                />
                <Button type="submit" variant="secondary" aria-label="Nueva cuenta separada">
                  <Plus className="h-5 w-5" aria-hidden />
                </Button>
              </div>
            </form>
          </div>
        </>
      )}
    </div>
  )
}

function OrderCard({
  order,
  pending
}: {
  order: OpenOrderSummary
  pending: boolean
}): React.JSX.Element {
  return (
    <Link
      to={`/orders/${order.id}`}
      className="block rounded-2xl border border-cream-dark bg-white p-4 shadow-sm transition hover:border-accent hover:shadow-md"
    >
      {/* With a name, the name is what people look for ("Juan"); the type goes below. */}
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate text-lg font-bold">
            {order.label ?? order.tableName ?? orderTypeLabels[order.type]}
          </span>
          {order.label && (
            <span className="block text-sm text-slate-500">
              {order.tableName ?? orderTypeLabels[order.type]}
            </span>
          )}
        </span>
        <span className="text-lg font-bold tabular-nums">
          {formatMoney(order.subtotal + order.deliveryFee)}
        </span>
      </div>
      <div className="mt-1 text-sm text-slate-500">
        {order.itemCount} {order.itemCount === 1 ? 'producto' : 'productos'} · {order.openedByName}
      </div>
      {pending && (
        <span className="mt-2 inline-block rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-brand-dark">
          Pendiente de un turno anterior
        </span>
      )}
    </Link>
  )
}

export default TablesPage
