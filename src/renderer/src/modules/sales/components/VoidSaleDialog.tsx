import { useState } from 'react'
import { orderTitle } from '@shared/labels'
import { formatMoney } from '@shared/money'
import type { OrderDetail } from '@shared/types'
import { useCan } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import Field, { inputClass } from '@renderer/components/ui/Field'

const QUICK_REASONS = [
  'Método de pago equivocado',
  'Cobro equivocado',
  'Pedido duplicado',
  'El cliente no recibió el pedido'
]

type VoidSaleDialogProps = {
  sale: OrderDetail
  onVoided: (result: { voided: OrderDetail; reopenedOrderId: string | null }) => void
  onClose: () => void
}

// Fase D: voiding a charged sale. It explains what will happen, asks for a reason,
// and needs an administrator's password (their own, or typed by the cashier).
function VoidSaleDialog({ sale, onVoided, onClose }: VoidSaleDialogProps): React.JSX.Element {
  const canAuthorize = useCan('sale.void')
  const [reason, setReason] = useState('')
  const [restock, setRestock] = useState(true)
  const [reopen, setReopen] = useState(false)
  const [adminUsername, setAdminUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const refunds = sale.payments.filter((payment) => payment.refundOf === null)

  const submit = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.sales.void(sale.id, {
      reason,
      restock,
      reopen,
      authorizer: {
        username: canAuthorize ? null : adminUsername.trim() || null,
        password
      }
    })
    setBusy(false)
    setPassword('')
    if (!result.ok) setError(result.error)
    else onVoided(result.data)
  }

  return (
    <Dialog title={`Anular venta · Factura ${sale.receiptNumber}`} size="lg" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
        className="space-y-4"
      >
        <div className="rounded-xl bg-red-50 px-4 py-3 text-red-800">
          <p>
            <strong>{orderTitle(sale)}</strong> por <strong>{formatMoney(sale.total)}</strong>{' '}
            dejará de contar como venta. No se borra: queda como <strong>anulada</strong> con su
            número de factura.
          </p>
          <p className="mt-2">Se registra la devolución de:</p>
          <ul className="mt-1 list-inside list-disc">
            {refunds.map((payment) => (
              <li key={payment.id}>
                {payment.methodName}: {formatMoney(payment.amount)}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-sm">
            Si se devuelve efectivo, sale de la caja abierta y el efectivo esperado del cierre baja.
          </p>
        </div>

        <Field label="Motivo" htmlFor="void-reason">
          <input
            id="void-reason"
            autoFocus
            maxLength={120}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          {QUICK_REASONS.map((quick) => (
            <button
              key={quick}
              type="button"
              onClick={() => setReason(quick)}
              className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium ring-1 ring-slate-300 hover:bg-cream"
            >
              {quick}
            </button>
          ))}
        </div>

        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={restock}
            onChange={(event) => setRestock(event.target.checked)}
            className="mt-1 h-5 w-5 accent-brand"
          />
          <span>
            <span className="font-medium">Devolver los productos al inventario</span>
            <span className="block text-sm text-slate-500">
              Desmárcalo si la comida o bebida ya se consumió.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={reopen}
            onChange={(event) => setReopen(event.target.checked)}
            className="mt-1 h-5 w-5 accent-brand"
          />
          <span>
            <span className="font-medium">Reabrir la cuenta para cobrarla de nuevo</span>
            <span className="block text-sm text-slate-500">
              Crea una cuenta abierta con los mismos productos y precios. Útil si el error fue el
              método de pago.
            </span>
          </span>
        </label>

        <div className="rounded-xl bg-cream p-4">
          <p className="mb-3 font-medium">Autorización de un administrador</p>
          {canAuthorize ? (
            <Field label="Tu contraseña" htmlFor="void-password">
              <input
                id="void-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
              />
            </Field>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Usuario administrador" htmlFor="void-admin">
                <input
                  id="void-admin"
                  autoComplete="off"
                  value={adminUsername}
                  onChange={(event) => setAdminUsername(event.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field label="Su contraseña" htmlFor="void-password">
                <input
                  id="void-password"
                  type="password"
                  autoComplete="off"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          )}
        </div>

        {error && <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{error}</p>}

        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Volver
          </Button>
          <Button
            type="submit"
            variant="dangerSolid"
            disabled={
              busy || !reason.trim() || !password || (!canAuthorize && !adminUsername.trim())
            }
          >
            Anular venta
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default VoidSaleDialog
