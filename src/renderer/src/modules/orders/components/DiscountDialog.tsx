import { useState } from 'react'
import { discountAmountFor, type DiscountType } from '@shared/billing'
import { formatAmount, formatMoney, parseMoney } from '@shared/money'
import type { OrderDetail } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import Field, { inputClass } from '@renderer/components/ui/Field'
import { formatPercent } from '@renderer/lib/form'

const QUICK_PERCENTS = [5, 10, 15, 20]

type DiscountDialogProps = {
  order: OrderDetail
  onSaved: (order: OrderDetail) => void
  onClose: () => void
}

// Whole-bill discount: a percentage or a fixed amount. Shows the result before
// applying it. Whoever applies it is recorded.
function DiscountDialog({ order, onSaved, onClose }: DiscountDialogProps): React.JSX.Element {
  const [type, setType] = useState<DiscountType>(order.discountType ?? 'PERCENT')
  const [valueText, setValueText] = useState(() => {
    if (order.discountType === 'PERCENT') return formatPercent(order.discountValue)
    if (order.discountType === 'AMOUNT') return formatAmount(order.discountValue)
    return ''
  })
  const [reason, setReason] = useState(order.discountReason ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Percent: "10" or "12,5" → basis points. Amount: "5.000" → pesos.
  const value =
    type === 'PERCENT'
      ? /^\d{1,3}([.,]\d{1,2})?$/.test(valueText.trim())
        ? Math.round(Number(valueText.trim().replace(',', '.')) * 100)
        : null
      : parseMoney(valueText)
  const preview =
    value !== null && value > 0 ? discountAmountFor(order.subtotal, type, value) : null

  const run = async (
    call: () => ReturnType<typeof window.api.orders.removeDiscount>
  ): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await call()
    setBusy(false)
    if (!result.ok) setError(result.error)
    else onSaved(result.data)
  }

  return (
    <Dialog title="Descuento" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (value === null || value <= 0) {
            setError(
              type === 'PERCENT'
                ? 'Escribe un porcentaje, por ejemplo 10'
                : 'Escribe un valor, por ejemplo 5.000'
            )
            return
          }
          run(() =>
            window.api.orders.setDiscount(order.id, { type, value, reason: reason.trim() || null })
          )
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de descuento">
          {(['PERCENT', 'AMOUNT'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={type === option}
              onClick={() => {
                setType(option)
                setValueText('')
                setError(null)
              }}
              className={`rounded-xl py-2.5 font-semibold ${
                type === option ? 'bg-accent text-brand-dark' : 'bg-cream text-slate-700'
              }`}
            >
              {option === 'PERCENT' ? 'Porcentaje (%)' : 'Valor fijo ($)'}
            </button>
          ))}
        </div>

        <Field
          label={type === 'PERCENT' ? 'Porcentaje' : 'Valor a descontar'}
          htmlFor="discount-value"
          error={error ?? undefined}
        >
          <input
            id="discount-value"
            autoFocus
            inputMode="decimal"
            autoComplete="off"
            value={valueText}
            onChange={(event) => setValueText(event.target.value)}
            placeholder={type === 'PERCENT' ? '10' : '5.000'}
            className={inputClass}
          />
        </Field>

        {type === 'PERCENT' && (
          <div className="flex gap-2">
            {QUICK_PERCENTS.map((percent) => (
              <button
                key={percent}
                type="button"
                onClick={() => setValueText(String(percent))}
                className="rounded-lg bg-white px-3 py-1.5 font-medium ring-1 ring-slate-300 hover:bg-cream"
              >
                {percent} %
              </button>
            ))}
          </div>
        )}

        <Field label="Motivo (opcional)" htmlFor="discount-reason">
          <input
            id="discount-reason"
            maxLength={80}
            autoComplete="off"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Cliente frecuente, cortesía…"
            className={inputClass}
          />
        </Field>

        {preview !== null && (
          <p className="rounded-xl bg-accent-soft px-4 py-3 text-lg">
            Descuento de <strong>{formatMoney(preview)}</strong>: la cuenta queda en{' '}
            <strong>{formatMoney(order.subtotal - preview)}</strong>
            {preview === order.subtotal && ' (sin costo)'}.
          </p>
        )}
        <p className="text-sm text-slate-500">Queda registrado quién aplicó el descuento.</p>

        <div className="flex justify-between gap-3">
          {order.discountType ? (
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => run(() => window.api.orders.removeDiscount(order.id))}
            >
              Quitar descuento
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-3">
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="accent" disabled={busy}>
              Aplicar descuento
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}

export default DiscountDialog
