import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { orderTitle } from '@shared/labels'
import { formatMoney } from '@shared/money'
import type { OpenOrderSummary, OrderDetail } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import { inputClass } from '@renderer/components/ui/Field'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'

const noOrders: OpenOrderSummary[] = []
const NEW = 'new'

type MoveItemsDialogProps = {
  order: OrderDetail
  onMoved: (result: { source: OrderDetail; target: OrderDetail }) => void
  onClose: () => void
}

// Split the bill (pass products to a new bill on the same table, each part is
// charged on its own) or join it (pass products to another open bill).
function MoveItemsDialog({ order, onMoved, onClose }: MoveItemsDialogProps): React.JSX.Element {
  const openOrders = useIpcQuery(window.api.orders.open, noOrders)
  // How many units of each line move; 0 = stays.
  const [moving, setMoving] = useState<Record<string, number>>({})
  const [target, setTarget] = useState<string>(NEW)
  const [label, setLabel] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Bills on the same table first: that is the usual case.
  const others = openOrders.data
    .filter((open) => open.id !== order.id)
    .sort((a, b) => Number(b.tableId === order.tableId) - Number(a.tableId === order.tableId))
  const amount = order.items.reduce((sum, item) => sum + (moving[item.id] ?? 0) * item.unitPrice, 0)
  const units = Object.values(moving).reduce((sum, n) => sum + n, 0)
  const allUnits = order.items.reduce((sum, item) => sum + item.quantity, 0)
  const set = (itemId: string, value: number): void =>
    setMoving((current) => ({ ...current, [itemId]: value }))

  const submit = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.orders.moveItems(order.id, {
      items: order.items
        .filter((item) => (moving[item.id] ?? 0) > 0)
        .map((item) => ({ itemId: item.id, quantity: moving[item.id] })),
      target:
        target === NEW
          ? { kind: 'new', label: label.trim() || null }
          : { kind: 'existing', orderId: target }
    })
    setBusy(false)
    if (result.ok) onMoved(result.data)
    else setError(result.error)
  }

  return (
    <Dialog title="Dividir o pasar productos" size="lg" onClose={onClose}>
      <p className="mb-3 text-slate-600">Escoge cuántas unidades de cada producto pasan.</p>
      <ul className="max-h-60 divide-y divide-cream-dark overflow-y-auto rounded-xl border border-cream-dark">
        {order.items.map((item) => {
          const value = moving[item.id] ?? 0
          return (
            <li key={item.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{item.productName}</p>
                <p className="text-sm text-slate-500 tabular-nums">
                  {item.quantity} en la cuenta · {formatMoney(item.unitPrice)} c/u
                  {item.modifiers.length > 0 &&
                    ` · ${item.modifiers.map((m) => m.name).join(', ')}`}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Pasar uno menos de ${item.productName}`}
                disabled={value === 0}
                onClick={() => set(item.id, value - 1)}
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-cream disabled:opacity-40"
              >
                <Minus className="h-4 w-4" aria-hidden />
              </button>
              <span className="w-8 text-center text-lg font-bold tabular-nums">{value}</span>
              <button
                type="button"
                aria-label={`Pasar uno más de ${item.productName}`}
                disabled={value === item.quantity}
                onClick={() => set(item.id, value + 1)}
                className="flex h-10 w-10 items-center justify-center rounded-lg bg-cream disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => set(item.id, value === item.quantity ? 0 : item.quantity)}
                className="w-16 rounded-lg px-2 py-2 text-sm font-semibold text-brand hover:bg-cream"
              >
                {value === item.quantity ? 'Ninguno' : 'Todos'}
              </button>
            </li>
          )
        })}
      </ul>

      <fieldset className="mt-4">
        <legend className="mb-2 font-medium">Pasar a</legend>
        <div className="space-y-2">
          <label
            className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 ${
              target === NEW ? 'border-accent bg-accent-soft' : 'border-cream-dark'
            }`}
          >
            <input
              type="radio"
              name="move-target"
              checked={target === NEW}
              onChange={() => setTarget(NEW)}
              className="h-5 w-5 accent-brand"
            />
            <span className="font-semibold whitespace-nowrap">Cuenta nueva</span>
            <input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              onFocus={() => setTarget(NEW)}
              maxLength={30}
              placeholder="Nombre (opcional): Juan, Cuenta 2…"
              aria-label="Nombre de la cuenta nueva"
              className={`${inputClass} py-2`}
            />
          </label>
          {others.map((other) => (
            <label
              key={other.id}
              className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2 ${
                target === other.id ? 'border-accent bg-accent-soft' : 'border-cream-dark'
              }`}
            >
              <input
                type="radio"
                name="move-target"
                checked={target === other.id}
                onChange={() => setTarget(other.id)}
                className="h-5 w-5 accent-brand"
              />
              <span className="flex-1 font-semibold">{orderTitle(other)}</span>
              <span className="text-slate-600 tabular-nums">{formatMoney(other.subtotal)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {units > 0 && units === allUnits && target !== NEW && (
        <p className="mt-3 rounded-lg bg-accent-soft px-4 py-2 text-sm text-brand-dark">
          Pasas todo: las dos cuentas quedan unidas y esta se cierra.
        </p>
      )}
      {error && <p className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-red-700">{error}</p>}

      <div className="mt-5 flex items-center justify-end gap-3">
        <span className="mr-auto text-slate-600">
          {units > 0 ? (
            <>
              Pasan {units} {units === 1 ? 'producto' : 'productos'} ·{' '}
              <strong className="tabular-nums">{formatMoney(amount)}</strong>
            </>
          ) : (
            'Nada escogido'
          )}
        </span>
        <Button variant="secondary" onClick={onClose}>
          Volver
        </Button>
        <Button variant="accent" disabled={busy || units === 0} onClick={submit}>
          Pasar productos
        </Button>
      </div>
    </Dialog>
  )
}

export default MoveItemsDialog
