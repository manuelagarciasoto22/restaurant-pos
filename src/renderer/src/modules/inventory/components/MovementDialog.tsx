import { useState } from 'react'
import type { RecordMovementInput } from '@shared/schemas/inventory.schema'
import type { InventoryItem } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import Field, { inputClass } from '@renderer/components/ui/Field'

export type MovementKind = RecordMovementInput['kind']

const texts: Record<MovementKind, { title: string; quantityLabel: string; reasonLabel: string }> = {
  PURCHASE: {
    title: 'Entrada de mercancía',
    quantityLabel: 'Unidades que llegaron',
    reasonLabel: 'Proveedor o nota (opcional)'
  },
  WASTE: {
    title: 'Desperdicio',
    quantityLabel: 'Unidades perdidas',
    reasonLabel: 'Motivo (vencido, roto…)'
  },
  RETURN: {
    title: 'Devolución al inventario',
    quantityLabel: 'Unidades que vuelven',
    reasonLabel: 'Motivo (opcional)'
  },
  COUNT: {
    title: 'Conteo físico',
    quantityLabel: 'Unidades que hay realmente',
    reasonLabel: 'Motivo del ajuste'
  }
}

type MovementDialogProps = {
  product: InventoryItem
  kind: MovementKind
  // The first count of a product sets its initial stock and needs no reason.
  isFirstCount: boolean
  onSaved: (product: InventoryItem) => void
  onClose: () => void
}

function MovementDialog({
  product,
  kind,
  isFirstCount,
  onSaved,
  onClose
}: MovementDialogProps): React.JSX.Element {
  const [quantityText, setQuantityText] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const text = texts[kind]

  const quantity = /^\d+$/.test(quantityText.trim()) ? Number(quantityText.trim()) : null
  // For a count, show the difference the app will record before saving it.
  const difference = kind === 'COUNT' && quantity !== null ? quantity - product.stock : null

  const save = async (): Promise<void> => {
    if (quantity === null) {
      setError('Escribe un número entero')
      return
    }
    setBusy(true)
    setError(null)
    const result = await window.api.inventory.record({
      productId: product.id,
      kind,
      quantity,
      reason: reason.trim() || null
    })
    setBusy(false)
    if (!result.ok) setError(result.error)
    else onSaved(result.data)
  }

  return (
    <Dialog
      title={`${isFirstCount && kind === 'COUNT' ? 'Conteo inicial' : text.title}: ${product.name}`}
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
        className="space-y-4"
      >
        <p className="text-slate-600">
          Stock en el sistema: <strong className="tabular-nums">{product.stock}</strong>
        </p>

        <Field label={text.quantityLabel} htmlFor="movement-quantity">
          <input
            id="movement-quantity"
            autoFocus
            inputMode="numeric"
            value={quantityText}
            onChange={(event) => setQuantityText(event.target.value)}
            className={`${inputClass} max-w-40`}
          />
        </Field>

        {difference !== null && !isFirstCount && (
          <p
            className={`rounded-lg px-4 py-3 font-medium ${
              difference === 0
                ? 'bg-success-soft text-success'
                : difference < 0
                  ? 'bg-red-50 text-red-700'
                  : 'bg-accent-soft text-brand-dark'
            }`}
          >
            {difference === 0
              ? 'Coincide con el sistema: no hay nada que ajustar.'
              : difference < 0
                ? `Faltan ${-difference} unidades: se registrará un ajuste de ${difference}.`
                : `Sobran ${difference} unidades: se registrará un ajuste de +${difference}.`}
          </p>
        )}

        {!(kind === 'COUNT' && isFirstCount) && (
          <Field label={text.reasonLabel} htmlFor="movement-reason">
            <input
              id="movement-reason"
              maxLength={120}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              className={inputClass}
            />
          </Field>
        )}

        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{error}</p>}

        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy || quantityText.trim() === ''}>
            Guardar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default MovementDialog
