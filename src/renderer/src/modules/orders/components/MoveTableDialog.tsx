import { useState } from 'react'
import { Armchair, CircleCheck, Clock } from 'lucide-react'
import type { OpenOrderSummary, OrderDetail } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import { useTables } from '@renderer/modules/tables/hooks/useTables'

const noOrders: OpenOrderSummary[] = []

type MoveTableDialogProps = {
  order: OrderDetail
  onMoved: (order: OrderDetail) => void
  onClose: () => void
}

// The customers change table: the whole bill goes with them. Occupied tables can
// be chosen too (the bill is added as a separate bill there).
function MoveTableDialog({ order, onMoved, onClose }: MoveTableDialogProps): React.JSX.Element {
  const tables = useTables()
  const openOrders = useIpcQuery(window.api.orders.open, noOrders)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const occupied = new Set(openOrders.data.map((open) => open.tableId))
  const choices = tables.data.filter((table) => table.isActive && table.id !== order.tableId)

  const move = async (tableId: string): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.orders.moveToTable(order.id, tableId)
    setBusy(false)
    if (result.ok) onMoved(result.data)
    else setError(result.error)
  }

  return (
    <Dialog title={`Cambiar de mesa · ${order.tableName}`} size="lg" onClose={onClose}>
      <p className="mb-4 text-slate-600">
        La cuenta pasa completa a la mesa que escojas, con sus productos, nombre y descuento.
      </p>
      {tables.status === 'loading' ? (
        <p className="text-slate-500">Cargando mesas…</p>
      ) : choices.length === 0 ? (
        <p className="text-slate-500">No hay otras mesas activas.</p>
      ) : (
        <div className="grid max-h-80 grid-cols-3 gap-3 overflow-y-auto p-1">
          {choices.map((table) => {
            const busyTable = occupied.has(table.id)
            return (
              <button
                key={table.id}
                type="button"
                disabled={busy}
                onClick={() => move(table.id)}
                className={`flex flex-col items-center rounded-xl border-2 border-cream-dark p-3 hover:border-accent ${
                  busyTable ? 'bg-accent-soft' : 'bg-white'
                }`}
              >
                <Armchair className="h-6 w-6 text-brand" strokeWidth={1.5} aria-hidden />
                <span className="font-bold">{table.name}</span>
                {table.zone && <span className="text-xs text-slate-500">{table.zone}</span>}
                {busyTable ? (
                  <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-brand-dark">
                    <Clock className="h-3.5 w-3.5" aria-hidden /> Ocupada
                  </span>
                ) : (
                  <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-success">
                    <CircleCheck className="h-3.5 w-3.5" aria-hidden /> Disponible
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}
      {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-red-700">{error}</p>}
      <div className="mt-6 flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          Volver
        </Button>
      </div>
    </Dialog>
  )
}

export default MoveTableDialog
