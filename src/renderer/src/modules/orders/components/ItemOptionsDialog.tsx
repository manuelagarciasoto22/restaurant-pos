import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { formatMoney, parseMoney } from '@shared/money'
import type { ItemModifiersInput } from '@shared/schemas/modifier.schema'
import type { Modifier, OrderItem } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import { inputClass } from '@renderer/components/ui/Field'

type ItemOptionsDialogProps = {
  item: OrderItem
  // Additions configured for this product's category, already filtered to active ones.
  options: Modifier[]
  onSave: (input: ItemModifiersInput) => Promise<void>
  onClose: () => void
}

type Typed = { name: string; price: number }

// The additions of one product line, all optional: the ones from the menu
// (Productos → Adiciones: "Queso extra" + 3.000, "Sin cebolla") and others typed
// at the moment with their price ("Salsa de ajo" + 2.000).
function ItemOptionsDialog({
  item,
  options,
  onSave,
  onClose
}: ItemOptionsDialogProps): React.JSX.Element {
  // An addition deactivated since it was chosen can no longer be offered: it starts
  // unticked and the dialog says so.
  const offered = new Set(options.map((option) => option.id))
  const [selected, setSelected] = useState<string[]>(
    item.modifiers.flatMap((m) => (m.modifierId && offered.has(m.modifierId) ? [m.modifierId] : []))
  )
  const retired = item.modifiers.filter((m) => m.modifierId && !offered.has(m.modifierId))
  const [typed, setTyped] = useState<Typed[]>(
    item.modifiers.filter((m) => m.modifierId === null).map(({ name, price }) => ({ name, price }))
  )
  const [newName, setNewName] = useState('')
  const [newPrice, setNewPrice] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const toggle = (id: string): void =>
    setSelected((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    )

  const addTyped = (): void => {
    const name = newName.trim()
    const price = newPrice.trim() ? parseMoney(newPrice) : 0
    if (!name) {
      setError('Escribe qué es la adición')
      return
    }
    if (price === null) {
      setError('Escribe el valor en pesos, sin centavos. Ej: 2.000')
      return
    }
    setTyped((current) => [...current, { name, price }])
    setNewName('')
    setNewPrice('')
    setError(null)
  }

  // The product price without the additions it has now, plus the chosen ones.
  const basePrice = item.unitPrice - item.modifiers.reduce((sum, m) => sum + m.price, 0)
  const extras =
    options
      .filter((option) => selected.includes(option.id))
      .reduce((sum, option) => sum + option.price, 0) +
    typed.reduce((sum, addition) => sum + addition.price, 0)
  const unitPrice = basePrice + extras
  const pendingTyped = newName.trim() !== ''

  return (
    <Dialog title={`Adiciones · ${item.productName}`} size="lg" onClose={onClose}>
      {options.length > 0 && (
        <div className="grid max-h-64 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
          {options.map((option) => {
            const checked = selected.includes(option.id)
            return (
              <label
                key={option.id}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 px-3 py-3 ${
                  checked ? 'border-accent bg-accent-soft' : 'border-cream-dark bg-white'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(option.id)}
                  className="h-5 w-5 accent-brand"
                />
                <span className="flex-1 font-medium">{option.name}</span>
                <span className="text-sm text-slate-600 tabular-nums">
                  {option.price > 0 ? `+ ${formatMoney(option.price)}` : 'Sin costo'}
                </span>
              </label>
            )
          })}
        </div>
      )}

      <div className={options.length > 0 ? 'mt-4 border-t border-cream-dark pt-4' : ''}>
        <p className="mb-2 font-medium">Otra adición</p>
        {typed.length > 0 && (
          <ul className="mb-3 space-y-2">
            {typed.map((addition, index) => (
              <li
                key={`${addition.name}-${index}`}
                className="flex items-center gap-3 rounded-xl border-2 border-accent bg-accent-soft px-3 py-2"
              >
                <span className="flex-1 font-medium">{addition.name}</span>
                <span className="text-sm text-slate-600 tabular-nums">
                  {addition.price > 0 ? `+ ${formatMoney(addition.price)}` : 'Sin costo'}
                </span>
                <button
                  type="button"
                  aria-label={`Quitar ${addition.name}`}
                  onClick={() => setTyped((current) => current.filter((_, i) => i !== index))}
                  className="rounded-lg p-1 text-red-700 hover:bg-red-50"
                >
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <input
              aria-label="Qué es la adición"
              autoFocus={options.length === 0}
              maxLength={40}
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  addTyped()
                }
              }}
              placeholder="Salsa de ajo, doble carne…"
              className={inputClass}
            />
          </div>
          <div className="w-36 shrink-0">
            <input
              aria-label="Valor de la adición"
              inputMode="numeric"
              value={newPrice}
              onChange={(event) => setNewPrice(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  addTyped()
                }
              }}
              placeholder="$ 2.000"
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <Button variant="secondary" onClick={addTyped} aria-label="Agregar adición">
            <Plus className="h-5 w-5" aria-hidden />
          </Button>
        </div>
      </div>

      {retired.length > 0 && (
        <p className="mt-4 rounded-lg bg-accent-soft px-4 py-3 text-sm text-brand-dark">
          {retired.map((m) => m.name).join(', ')} ya no se ofrece: si guardas, se quita de esta
          línea.
        </p>
      )}
      {error && <p className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-red-700">{error}</p>}

      <p className="mt-4 text-lg">
        Precio por unidad: <strong className="tabular-nums">{formatMoney(unitPrice)}</strong>
        {item.quantity > 1 && (
          <span className="text-slate-500">
            {' '}
            · {item.quantity} unidades = {formatMoney(unitPrice * item.quantity)}
          </span>
        )}
      </p>
      {item.quantity > 1 && (
        <p className="text-sm text-slate-500">
          Las adiciones aplican a las {item.quantity} unidades de esta línea. Si solo una lleva
          adiciones, baja la cantidad a 1 y agrega la otra por separado.
        </p>
      )}

      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        <Button
          variant="accent"
          disabled={busy}
          title={pendingTyped ? 'Toca + para agregar la adición escrita' : undefined}
          onClick={async () => {
            // A typed addition not yet added with "+" is added on save, if valid.
            let finalTyped = typed
            if (pendingTyped) {
              const price = newPrice.trim() ? parseMoney(newPrice) : 0
              if (price === null) {
                setError('Escribe el valor en pesos, sin centavos. Ej: 2.000')
                return
              }
              finalTyped = [...typed, { name: newName.trim(), price }]
            }
            setBusy(true)
            await onSave({ modifierIds: selected, custom: finalTyped })
            setBusy(false)
          }}
        >
          Guardar adiciones
        </Button>
      </div>
    </Dialog>
  )
}

export default ItemOptionsDialog
