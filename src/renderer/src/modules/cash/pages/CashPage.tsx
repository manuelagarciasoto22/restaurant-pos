import { useState } from 'react'
import { formatMoney } from '@shared/money'
import type { CashShift } from '@shared/types'
import { useCan } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import { formatDateTime } from '@renderer/lib/format'
import CloseShiftPanel from '../components/CloseShiftPanel'
import OpenShiftForm from '../components/OpenShiftForm'

const noShift = null as CashShift | null
const noHistory: CashShift[] = []

function CashPage(): React.JSX.Element {
  const current = useIpcQuery(window.api.cash.current, noShift)
  const history = useIpcQuery(window.api.cash.history, noHistory)
  const canClose = useCan('cash.close')
  const [closing, setClosing] = useState(false)

  const refresh = async (): Promise<void> => {
    setClosing(false)
    await Promise.all([current.reload(), history.reload()])
  }

  if (current.status === 'loading') return <p className="text-slate-500">Cargando caja…</p>
  if (current.status === 'error') return <p className="text-red-700">Error: {current.error}</p>

  const shift = current.data

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold text-brand">Caja</h1>

      {shift ? (
        <div className="flex max-w-xl items-center justify-between gap-6 rounded-xl bg-white p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-xl font-bold text-success">
              <span className="h-3 w-3 rounded-full bg-success" /> Caja abierta
            </div>
            <p className="mt-1 text-slate-600">
              Por {shift.openedByName} · {formatDateTime(shift.openedAt)}
            </p>
            <p className="text-slate-600">Base: {formatMoney(shift.openingAmount)}</p>
          </div>
          {canClose && <Button onClick={() => setClosing(true)}>Cerrar caja</Button>}
        </div>
      ) : (
        <OpenShiftForm onOpened={refresh} />
      )}

      <section>
        <h2 className="mb-3 text-xl font-bold">Cierres recientes</h2>
        {history.data.length === 0 ? (
          <p className="text-slate-500">Todavía no hay cierres de caja.</p>
        ) : (
          <table className="w-full overflow-hidden rounded-xl bg-white text-left shadow-sm">
            <thead className="bg-cream text-sm text-slate-500 uppercase">
              <tr>
                <th className="px-5 py-3 font-semibold">Cierre</th>
                <th className="px-5 py-3 font-semibold">Cerró</th>
                <th className="px-5 py-3 text-right font-semibold">Esperado</th>
                <th className="px-5 py-3 text-right font-semibold">Contado</th>
                <th className="px-5 py-3 text-right font-semibold">Diferencia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {history.data.map((item) => (
                <tr key={item.id}>
                  <td className="px-5 py-3">{item.closedAt && formatDateTime(item.closedAt)}</td>
                  <td className="px-5 py-3">{item.closedByName}</td>
                  <td className="px-5 py-3 text-right">{formatMoney(item.expectedCash ?? 0)}</td>
                  <td className="px-5 py-3 text-right">{formatMoney(item.countedCash ?? 0)}</td>
                  <td
                    className={`px-5 py-3 text-right font-semibold ${
                      (item.difference ?? 0) < 0
                        ? 'text-red-700'
                        : (item.difference ?? 0) > 0
                          ? 'text-amber-700'
                          : 'text-success'
                    }`}
                  >
                    {formatMoney(item.difference ?? 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {closing && (
        <Dialog title="Cerrar caja" size="lg" onClose={() => setClosing(false)}>
          <CloseShiftPanel onClosed={refresh} onCancel={() => setClosing(false)} />
        </Dialog>
      )}
    </div>
  )
}

export default CashPage
