import { useState } from 'react'
import { formatAmount, parseMoney } from '@shared/money'
import type { OrderDetail } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import DeliveryFeeField from './DeliveryFeeField'

// Change the delivery fee of an open delivery order (it varies with the distance).
function DeliveryFeeDialog({
  order,
  onSaved,
  onClose
}: {
  order: OrderDetail
  onSaved: (order: OrderDetail) => void
  onClose: () => void
}): React.JSX.Element {
  const [text, setText] = useState(order.deliveryFee > 0 ? formatAmount(order.deliveryFee) : '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (): Promise<void> => {
    const fee = text.trim() ? parseMoney(text) : 0
    if (fee === null) {
      setError('Escribe el valor en pesos, sin centavos. Ej: 5.000')
      return
    }
    setBusy(true)
    const result = await window.api.orders.setDeliveryFee(order.id, fee)
    setBusy(false)
    if (result.ok) onSaved(result.data)
    else setError(result.error)
  }

  return (
    <Dialog title="Valor del domicilio" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
        className="space-y-4"
      >
        <DeliveryFeeField value={text} onChange={setText} autoFocus />
        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{error}</p>}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="accent" disabled={busy}>
            Guardar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default DeliveryFeeDialog
