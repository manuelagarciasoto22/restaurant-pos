import { useState } from 'react'
import { calculateBill, settlePayments, type Tender } from '@shared/billing'
import { formatAmount, formatMoney, parseMoney } from '@shared/money'
import type { OrderDetail, PaymentMethod } from '@shared/types'
import { useAppStore } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import { inputClass } from '@renderer/components/ui/Field'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import { formatPercent } from '@renderer/lib/form'
import { orderTitle } from '@shared/labels'

const noMethods: PaymentMethod[] = []
const QUICK_BILLS = [20_000, 50_000, 100_000]

type TenderRow = { key: number; method: PaymentMethod; amountText: string }

type ChargeDialogProps = {
  order: OrderDetail
  onCharged: (order: OrderDetail) => void
  onClose: () => void
}

// CU-04. Uses the same calculateBill/settlePayments as the main process, so what
// the cashier sees here is exactly what will be saved.
function ChargeDialog({ order, onCharged, onClose }: ChargeDialogProps): React.JSX.Element {
  const business = useAppStore((state) => state.business)
  const methods = useIpcQuery(window.api.payments.methods, noMethods)
  // The tip always starts unchecked: customers do not always leave one, and
  // charging it by mistake is worse than ticking it when they do (RN-20).
  const [includeTip, setIncludeTip] = useState(false)
  const [rows, setRows] = useState<TenderRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const taxRateBp = business?.taxEnabled ? business.taxRateBp : 0
  const tipRateBp = business?.tipEnabled && includeTip ? business.tipRateBp : 0
  const deliveryFee = order.type === 'DELIVERY' ? order.deliveryFee : 0
  const bill = calculateBill(
    order.subtotal,
    order.discountAmount,
    taxRateBp,
    tipRateBp,
    deliveryFee
  )

  const tenders: Tender[] = rows.map((row) => ({
    methodId: row.method.id,
    isCash: row.method.isCash,
    amount: parseMoney(row.amountText) ?? 0
  }))
  // A bill that comes to $0 (100 % discount) is settled with no payments at all.
  const settlement =
    rows.length > 0 || bill.total === 0 ? settlePayments(bill.total, tenders) : null
  const paidSoFar = tenders.reduce((sum, t) => sum + t.amount, 0)
  const remaining = Math.max(bill.total - paidSoFar, 0)

  // A new payment row starts with whatever is still missing.
  const addMethod = (method: PaymentMethod): void => {
    setError(null)
    setRows((current) => [
      ...current,
      { key: Date.now(), method, amountText: remaining > 0 ? formatAmount(remaining) : '' }
    ])
  }

  const updateRow = (key: number, amountText: string): void =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, amountText } : row)))

  const removeRow = (key: number): void =>
    setRows((current) => current.filter((row) => row.key !== key))

  const charge = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.orders.charge(order.id, {
      includeTip,
      tenders: tenders.map(({ methodId, amount }) => ({ methodId, amount }))
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onCharged(result.data)
  }

  const activeMethods = methods.data.filter((method) => method.isActive)
  const usesCash = rows.some((row) => row.method.isCash)

  return (
    <Dialog title={`Cobrar · ${orderTitle(order)}`} size="lg" onClose={onClose}>
      <dl className="space-y-1 text-lg">
        <Line label="Subtotal" value={formatMoney(bill.subtotal)} />
        {bill.discountAmount > 0 && (
          <Line label="Descuento" value={`-${formatMoney(bill.discountAmount)}`} />
        )}
        {taxRateBp > 0 && (
          <Line label={`IVA ${formatPercent(taxRateBp)} %`} value={formatMoney(bill.taxAmount)} />
        )}
        {business?.tipEnabled && (
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-slate-600">
              <input
                type="checkbox"
                checked={includeTip}
                onChange={(event) => setIncludeTip(event.target.checked)}
                className="h-5 w-5 accent-brand"
              />
              Incluir propina ({formatPercent(business.tipRateBp)} %)
            </label>
            <span className="tabular-nums">{formatMoney(bill.tipAmount)}</span>
          </div>
        )}
        {order.type === 'DELIVERY' && (
          <Line
            label={deliveryFee > 0 ? 'Domicilio' : 'Domicilio (sin valor)'}
            value={formatMoney(deliveryFee)}
          />
        )}
        <div className="flex justify-between border-t border-slate-200 pt-2 text-3xl font-bold text-brand">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatMoney(bill.total)}</dd>
        </div>
      </dl>

      <div className="mt-5">
        <div className="mb-2 font-medium">Agregar pago</div>
        <div className="flex flex-wrap gap-2">
          {activeMethods.map((method) => (
            <Button
              key={method.id}
              variant="secondary"
              disabled={method.isCash && usesCash}
              onClick={() => addMethod(method)}
            >
              {method.name}
            </Button>
          ))}
        </div>
      </div>

      {rows.length > 0 && (
        <ul className="mt-4 space-y-3">
          {rows.map((row) => (
            <li key={row.key} className="rounded-lg bg-cream p-3">
              <div className="flex items-center gap-3">
                <span className="w-32 shrink-0 font-semibold">
                  {row.method.isCash ? 'Recibido' : row.method.name}
                </span>
                <input
                  autoFocus
                  inputMode="numeric"
                  value={row.amountText}
                  onChange={(event) => updateRow(row.key, event.target.value)}
                  className={inputClass}
                  aria-label={`Monto ${row.method.name}`}
                />
                <button
                  type="button"
                  onClick={() => removeRow(row.key)}
                  className="px-2 text-2xl text-slate-400 hover:text-red-600"
                  aria-label="Quitar pago"
                >
                  ×
                </button>
              </div>
              {row.method.isCash && (
                <div className="mt-2 flex gap-2 pl-35">
                  {QUICK_BILLS.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => updateRow(row.key, formatAmount(amount))}
                      className="rounded-md bg-white px-3 py-1.5 text-sm font-medium ring-1 ring-cream-dark hover:bg-slate-100"
                    >
                      {formatMoney(amount)}
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {settlement?.ok && settlement.change > 0 && (
        <p className="mt-4 rounded-lg bg-success-soft px-4 py-3 text-2xl font-bold text-success">
          Vueltas: {formatMoney(settlement.change)}
        </p>
      )}
      {settlement && !settlement.ok && (
        <p className="mt-4 rounded-lg bg-accent-soft px-4 py-3 text-lg font-medium text-brand-dark">
          {settlement.error}
          {settlement.remaining > 0 && `: faltan ${formatMoney(settlement.remaining)}`}
        </p>
      )}
      {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-red-700">{error}</p>}

      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>
          Volver
        </Button>
        <Button
          size="lg"
          variant="accent"
          className="px-8"
          disabled={busy || !settlement?.ok}
          onClick={charge}
        >
          Confirmar cobro
        </Button>
      </div>
    </Dialog>
  )
}

function Line({ label, value }: { label: string; value: string }): React.JSX.Element {
  return (
    <div className="flex justify-between">
      <dt className="text-slate-600">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}

export default ChargeDialog
