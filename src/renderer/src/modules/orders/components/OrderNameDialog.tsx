import { useState } from 'react'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import Field, { inputClass } from '@renderer/components/ui/Field'

type OrderNameDialogProps = {
  title: string
  confirmLabel: string
  initialName?: string | null
  // Resolves to an error message to show, or null when it worked.
  onSubmit: (name: string | null) => Promise<string | null>
  onClose: () => void
}

// The optional name of a bill: who the takeaway is for, or a counter customer.
// Leaving it blank is fine: the order is created anyway.
function OrderNameDialog({
  title,
  confirmLabel,
  initialName = null,
  onSubmit,
  onClose
}: OrderNameDialogProps): React.JSX.Element {
  const [name, setName] = useState(initialName ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  return (
    <Dialog title={title} onClose={onClose}>
      <form
        onSubmit={async (event) => {
          event.preventDefault()
          setBusy(true)
          setError(await onSubmit(name.trim() || null))
          setBusy(false)
        }}
        className="space-y-4"
      >
        <Field
          label="Nombre del cliente o pedido (opcional)"
          htmlFor="order-name"
          error={error ?? undefined}
        >
          <input
            id="order-name"
            autoFocus
            autoComplete="off"
            maxLength={30}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Juan, Domicilio calle 10…"
            className={inputClass}
          />
        </Field>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="accent" disabled={busy}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default OrderNameDialog
