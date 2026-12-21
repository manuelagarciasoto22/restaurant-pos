import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { formatMoney, parseMoney } from '@shared/money'
import { closeShiftSchema, type CloseShiftInput } from '@shared/schemas/cash.schema'
import type { ShiftSummary } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Field, { inputClass } from '@renderer/components/ui/Field'
import { moneyText } from '@renderer/lib/form'
import { formatDateTime } from '@renderer/lib/format'

const closeShiftFormSchema = closeShiftSchema.extend({ countedCash: moneyText })

type CloseShiftFormProps = {
  summary: ShiftSummary
  onClosed: () => void
  onCancel?: () => void
}

// CU-06: shows what should be in the drawer, the cashier counts it, and the
// difference is saved (RN-05, RN-06).
function CloseShiftForm({ summary, onClosed, onCancel }: CloseShiftFormProps): React.JSX.Element {
  const {
    register,
    handleSubmit,
    setError,
    resetField,
    control,
    formState: { errors, isSubmitting }
  } = useForm<z.input<typeof closeShiftFormSchema>, unknown, CloseShiftInput>({
    resolver: zodResolver(closeShiftFormSchema),
    defaultValues: { countedCash: '', password: '' }
  })

  // Live difference while typing, so the cashier sees a mismatch before confirming.
  const countedText = useWatch({ control, name: 'countedCash' })
  const counted = parseMoney(countedText ?? '')
  const difference = counted === null ? null : counted - summary.expectedCash

  const onSubmit = async (input: CloseShiftInput): Promise<void> => {
    const result = await window.api.cash.close(input)
    if (!result.ok) {
      resetField('password')
      setError('root', { message: result.error })
      return
    }
    onClosed()
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <dl className="space-y-2 rounded-lg bg-cream p-4 text-lg">
        <Row label="Abierta por">
          {summary.shift.openedByName}, {formatDateTime(summary.shift.openedAt)}
        </Row>
        <Row label="Base inicial">{formatMoney(summary.shift.openingAmount)}</Row>
        <Row label="Ventas en efectivo">{formatMoney(summary.cashSales)}</Row>
        {summary.salesByMethod.map((sale) => (
          <Row key={sale.method} label={`Ventas ${sale.method}`}>
            {formatMoney(sale.total)}
          </Row>
        ))}
        {summary.tips > 0 && (
          <Row label="Propinas (incluidas arriba)">{formatMoney(summary.tips)}</Row>
        )}
        {summary.deliveryFees > 0 && (
          <Row label="Domicilios (incluidos arriba, son del domiciliario)">
            {formatMoney(summary.deliveryFees)}
          </Row>
        )}
        {summary.refunds > 0 && (
          <Row label="Devoluciones por anulaciones (ya descontadas)">
            -{formatMoney(summary.refunds)}
          </Row>
        )}
        <div className="border-t border-slate-200 pt-2">
          <Row label="Efectivo esperado" strong>
            {formatMoney(summary.expectedCash)}
          </Row>
        </div>
      </dl>

      <Field
        label="Efectivo contado en la caja"
        htmlFor="counted-cash"
        error={errors.countedCash?.message}
      >
        <input
          id="counted-cash"
          autoFocus
          inputMode="numeric"
          autoComplete="off"
          className={inputClass}
          {...register('countedCash')}
        />
      </Field>

      {difference !== null && (
        <p
          className={`rounded-lg px-4 py-3 text-lg font-semibold ${
            difference === 0
              ? 'bg-success-soft text-success'
              : difference < 0
                ? 'bg-red-50 text-red-700'
                : 'bg-accent-soft text-brand-dark'
          }`}
        >
          {difference === 0
            ? 'La caja cuadra.'
            : difference < 0
              ? `Faltan ${formatMoney(-difference)}`
              : `Sobran ${formatMoney(difference)}`}
        </p>
      )}

      <Field label="Tu contraseña" htmlFor="close-password" error={errors.password?.message}>
        <input
          id="close-password"
          type="password"
          autoComplete="current-password"
          className={inputClass}
          {...register('password')}
        />
      </Field>

      {errors.root && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{errors.root.message}</p>
      )}

      <div className="flex justify-end gap-3">
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" disabled={isSubmitting}>
          Cerrar caja
        </Button>
      </div>
    </form>
  )
}

function Row({
  label,
  strong = false,
  children
}: {
  label: string
  strong?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className={`flex justify-between gap-4 ${strong ? 'font-bold' : ''}`}>
      <dt className="text-slate-600">{label}</dt>
      <dd className="text-right tabular-nums">{children}</dd>
    </div>
  )
}

export default CloseShiftForm
