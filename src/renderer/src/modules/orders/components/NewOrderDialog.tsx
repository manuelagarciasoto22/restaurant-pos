import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Bike, ShoppingBag, Utensils } from 'lucide-react'
import { parseMoney } from '@shared/money'
import { useAppStore } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import Field, { inputClass } from '@renderer/components/ui/Field'
import DeliveryFeeField from './DeliveryFeeField'

type NoTableType = 'COUNTER' | 'TAKEAWAY' | 'DELIVERY'

const choices: { type: NoTableType; label: string; hint: string; icon: typeof Bike }[] = [
  { type: 'COUNTER', label: 'Comer en el lugar', hint: 'Sin mesa asignada', icon: Utensils },
  { type: 'TAKEAWAY', label: 'Recoger', hint: 'El cliente lo recoge', icon: ShoppingBag },
  { type: 'DELIVERY', label: 'Domicilio', hint: 'Se lleva a la casa', icon: Bike }
]

// Every order without a table starts here: the type, an optional name to
// recognize it ("Juan", "Calle 10") and, for a delivery, its fee. The type can be
// changed later on the order.
function NewOrderDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const navigate = useNavigate()
  const useTables = useAppStore((state) => state.business?.useTables ?? true)
  const [type, setType] = useState<NoTableType>('COUNTER')
  const [name, setName] = useState('')
  const [feeText, setFeeText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (): Promise<void> => {
    const fee = type === 'DELIVERY' && feeText.trim() ? parseMoney(feeText) : 0
    if (fee === null) {
      setError('Escribe el valor en pesos, sin centavos. Ej: 5.000')
      return
    }
    setBusy(true)
    setError(null)
    const created = await window.api.orders.create({
      type,
      tableId: null,
      label: name.trim() || null
    })
    if (!created.ok) {
      setBusy(false)
      setError(created.error)
      return
    }
    if (fee > 0) {
      // The order exists anyway: if this fails, the fee can be set on the order.
      const saved = await window.api.orders.setDeliveryFee(created.data.id, fee)
      if (!saved.ok) console.error(saved.error)
    }
    navigate(`/orders/${created.data.id}`)
  }

  return (
    <Dialog title={useTables ? 'Nuevo pedido' : 'Nueva cuenta'} size="lg" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Tipo de pedido">
          {choices.map(({ type: value, label, hint, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={type === value}
              onClick={() => setType(value)}
              className={`flex flex-col items-center gap-1 rounded-xl border-2 px-2 py-4 text-center ${
                type === value ? 'border-accent bg-accent-soft' : 'border-cream-dark bg-white'
              }`}
            >
              <Icon className="h-7 w-7 text-brand" strokeWidth={1.5} aria-hidden />
              <span className="font-bold">{label}</span>
              <span className="text-xs text-slate-500">{hint}</span>
            </button>
          ))}
        </div>

        <Field label="Nombre del cliente o pedido (opcional)" htmlFor="order-name">
          <input
            id="order-name"
            autoFocus
            autoComplete="off"
            maxLength={30}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={type === 'DELIVERY' ? 'Juan, Calle 10…' : 'Juan, Carlos…'}
            className={inputClass}
          />
        </Field>
        {type === 'DELIVERY' && <DeliveryFeeField value={feeText} onChange={setFeeText} />}

        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{error}</p>}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="accent" disabled={busy}>
            {useTables ? 'Crear pedido' : 'Crear cuenta'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default NewOrderDialog
