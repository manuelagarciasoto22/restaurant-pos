import { useEffect, useState } from 'react'
import { formatMoney } from '@shared/money'
import type { ReportRange } from '@shared/schemas/report.schema'
import type { SalesReport } from '@shared/types'
import { useAppStore } from '@renderer/app/app.store'
import {
  customRange,
  periodLabels,
  presetRange,
  startOfDay,
  toDateInput,
  type PeriodKey
} from '../lib/periods'

const PRESETS: Exclude<PeriodKey, 'custom'>[] = [
  'today',
  'yesterday',
  'last7',
  'thisMonth',
  'lastMonth'
]

const dayFormatter = new Intl.DateTimeFormat('es-CO', {
  weekday: 'short',
  day: 'numeric',
  month: 'short'
})

type State =
  | { status: 'loading' }
  | { status: 'ready'; report: SalesReport }
  | { status: 'error'; error: string }

function ReportsPage(): React.JSX.Element {
  const dayEndHour = useAppStore((state) => state.business?.dayEndHour ?? 0)
  const [period, setPeriod] = useState<PeriodKey>('today')
  // At 1 a.m. in a bar, "today" is still the working day that started yesterday.
  const workingToday = toDateInput(startOfDay(new Date(), dayEndHour))
  const [customFrom, setCustomFrom] = useState(workingToday)
  const [customTo, setCustomTo] = useState(workingToday)
  const [state, setState] = useState<State>({ status: 'loading' })

  const range: ReportRange | null =
    period === 'custom'
      ? customRange(customFrom, customTo, dayEndHour)
      : presetRange(period, new Date(), dayEndHour)
  const rangeKey = range ? `${range.from}|${range.to}` : ''

  useEffect(() => {
    if (!rangeKey) return
    const [from, to] = rangeKey.split('|')
    // Ignore an answer that arrives after the user already picked another period.
    let cancelled = false
    window.api.reports.sales({ from, to }).then((result) => {
      if (cancelled) return
      setState(
        result.ok
          ? { status: 'ready', report: result.data }
          : { status: 'error', error: result.error }
      )
    })
    return () => {
      cancelled = true
    }
  }, [rangeKey])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-brand">Reportes</h1>
        <div className="flex flex-wrap gap-2">
          {[...PRESETS, 'custom' as const].map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setPeriod(key)}
              className={`rounded-full px-4 py-2 font-medium ${
                period === key
                  ? 'bg-accent text-brand-dark'
                  : 'bg-white text-slate-700 ring-1 ring-cream-dark'
              }`}
            >
              {periodLabels[key]}
            </button>
          ))}
        </div>
      </div>

      {period === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-4 shadow-sm">
          <label className="flex items-center gap-2">
            Desde
            <input
              type="date"
              value={customFrom}
              onChange={(event) => setCustomFrom(event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="flex items-center gap-2">
            Hasta
            <input
              type="date"
              value={customTo}
              onChange={(event) => setCustomTo(event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          {!range && (
            <span className="text-red-700">La fecha inicial debe ser anterior a la final.</span>
          )}
        </div>
      )}

      {state.status === 'loading' && <p className="text-slate-500">Calculando…</p>}
      {state.status === 'error' && <p className="text-red-700">Error: {state.error}</p>}
      {state.status === 'ready' && <ReportView report={state.report} />}
    </div>
  )
}

function ReportView({ report }: { report: SalesReport }): React.JSX.Element {
  const { summary } = report

  if (summary.salesCount === 0 && summary.cancelledCount === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-slate-300 p-10 text-center text-slate-500">
        No hay ventas en este período.
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat
          label="Ventas"
          value={formatMoney(summary.netSales)}
          hint="Productos menos descuentos, sin IVA ni propina"
          strong
        />
        <Stat label="Facturas" value={String(summary.salesCount)} />
        <Stat label="Ticket promedio" value={formatMoney(summary.averageTicket)} />
        <Stat
          label="Total cobrado"
          value={formatMoney(summary.collected)}
          hint="Ventas + IVA + propinas + domicilios"
        />
        <Stat label="IVA" value={formatMoney(summary.taxTotal)} />
        <Stat label="Propinas" value={formatMoney(summary.tipTotal)} hint="Son de los meseros" />
        <Stat
          label="Descuentos"
          value={formatMoney(summary.discountTotal)}
          hint={summary.discountCount > 0 ? `En ${summary.discountCount} facturas` : 'Ninguno'}
        />
        <Stat
          label="Cuentas canceladas"
          value={String(summary.cancelledCount)}
          hint={
            summary.cancelledCount > 0 ? `Por ${formatMoney(summary.cancelledValue)}` : undefined
          }
        />
        <Stat
          label="Domicilios"
          value={formatMoney(summary.deliveryTotal)}
          hint={
            summary.deliveryCount > 0
              ? `${summary.deliveryCount} ${summary.deliveryCount === 1 ? 'pedido' : 'pedidos'} · son del domiciliario`
              : 'Ninguno'
          }
        />
        <Stat
          label="Anulaciones"
          value={String(summary.voidCount)}
          hint={summary.voidCount > 0 ? `Por ${formatMoney(summary.voidValue)}` : 'Ninguna'}
        />
      </div>

      {report.byDay.length > 1 && (
        <Panel title="Ventas por día">
          <Bars
            rows={report.byDay.map((row) => {
              const [y, m, d] = row.day.split('-').map(Number)
              return {
                label: dayFormatter.format(new Date(y, m - 1, d)),
                value: row.netSales,
                detail: `${row.salesCount} fact.`
              }
            })}
          />
        </Panel>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Por método de pago">
          <Bars
            rows={report.byPaymentMethod.map((row) => ({ label: row.method, value: row.total }))}
          />
          <p className="mt-3 text-sm text-slate-500">
            En efectivo se cuenta lo que quedó en caja, ya descontadas las vueltas.
          </p>
        </Panel>

        <Panel title="Horas con más ventas">
          <Bars
            rows={report.byHour.map((row) => ({
              label: `${row.hour}:00 – ${row.hour + 1}:00`,
              value: row.netSales,
              detail: `${row.salesCount} fact.`
            }))}
          />
        </Panel>

        <Panel title="Productos más vendidos">
          <table className="w-full text-left">
            <thead className="text-sm text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Producto</th>
                <th className="pb-2 text-right font-medium">Cant.</th>
                <th className="pb-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {report.topProducts.map((row) => (
                <tr key={row.productId}>
                  <td className="py-2">{row.name}</td>
                  <td className="py-2 text-right font-semibold">{row.quantity}</td>
                  <td className="py-2 text-right">{formatMoney(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title="Por categoría">
          <Bars
            rows={report.byCategory.map((row) => ({
              label: row.category,
              value: row.total,
              detail: `${row.quantity} und.`
            }))}
          />
        </Panel>

        <Panel title="Por mesero">
          <table className="w-full text-left">
            <thead className="text-sm text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Mesero</th>
                <th className="pb-2 text-right font-medium">Fact.</th>
                <th className="pb-2 text-right font-medium">Ventas</th>
                <th className="pb-2 text-right font-medium">Propinas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {report.byWaiter.map((row) => (
                <tr key={row.userId}>
                  <td className="py-2">{row.name}</td>
                  <td className="py-2 text-right">{row.salesCount}</td>
                  <td className="py-2 text-right">{formatMoney(row.netSales)}</td>
                  <td className="py-2 text-right font-semibold">{formatMoney(row.tips)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>
    </div>
  )
}

function Stat({
  label,
  value,
  hint,
  strong = false
}: {
  label: string
  value: string
  hint?: string
  strong?: boolean
}): React.JSX.Element {
  return (
    <div className={`rounded-xl p-5 shadow-sm ${strong ? 'bg-brand text-white' : 'bg-white'}`}>
      <div className={`text-sm font-medium ${strong ? 'text-white/80' : 'text-slate-500'}`}>
        {label}
      </div>
      <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
      {hint && (
        <div className={`mt-1 text-sm ${strong ? 'text-white/80' : 'text-slate-500'}`}>{hint}</div>
      )}
    </div>
  )
}

function Panel({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="rounded-xl bg-white p-5 shadow-sm">
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

// Horizontal bars in plain CSS: enough for a POS, no chart library needed.
function Bars({
  rows
}: {
  rows: { label: string; value: number; detail?: string }[]
}): React.JSX.Element {
  if (rows.length === 0) return <p className="text-slate-500">Sin datos.</p>
  const max = Math.max(...rows.map((row) => row.value), 1)
  return (
    <ul className="space-y-2">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="flex justify-between gap-3 text-sm">
            <span className="font-medium">{row.label}</span>
            <span className="tabular-nums">
              {formatMoney(row.value)}
              {row.detail && <span className="ml-2 text-slate-500">{row.detail}</span>}
            </span>
          </div>
          <div className="mt-1 h-3 rounded-full bg-cream">
            <div
              className="h-3 rounded-full bg-brand"
              style={{ width: `${Math.max((row.value / max) * 100, 2)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

export default ReportsPage
