import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Ban, FileText } from 'lucide-react'
import { orderTitle } from '@shared/labels'
import { formatMoney } from '@shared/money'
import type { OrderDetail, PaidOrderSummary } from '@shared/types'
import { useCan } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import { inputClass } from '@renderer/components/ui/Field'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import { formatDateTime } from '@renderer/lib/format'
import ReceiptPreviewDialog from '../components/ReceiptPreviewDialog'
import VoidSaleDialog from '../components/VoidSaleDialog'

const noSales: PaidOrderSummary[] = []

// Charged bills, newest first: see the receipt with what was sold and how it was
// paid, reprint it (RN-33) or void it.
function SalesPage(): React.JSX.Element {
  const sales = useIpcQuery(window.api.sales.recent, noSales)
  const [search, setSearch] = useState('')
  const [voiding, setVoiding] = useState<OrderDetail | null>(null)
  const [viewing, setViewing] = useState<PaidOrderSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const canCharge = useCan('order.charge')
  const navigate = useNavigate()

  // The dialog needs the payments of the sale, so it loads the full bill first.
  const startVoid = async (id: string): Promise<void> => {
    setError(null)
    const result = await window.api.orders.get(id)
    if (result.ok) setVoiding(result.data)
    else setError(result.error)
  }

  if (sales.status === 'loading') return <p className="text-slate-500">Cargando ventas…</p>
  if (sales.status === 'error') return <p className="text-red-700">Error: {sales.error}</p>

  const number = search.trim().replace(/^0+/, '')
  const visible = number
    ? sales.data.filter((sale) => String(sale.receiptNumber).includes(number))
    : sales.data

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-brand">Ventas</h1>
        <input
          type="search"
          inputMode="numeric"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar factura N.º"
          className={`${inputClass} max-w-64`}
        />
      </div>

      {error && <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-red-700">{error}</p>}

      {visible.length === 0 ? (
        <p className="text-slate-500">
          {sales.data.length === 0 ? 'Todavía no hay ventas.' : 'No hay facturas con ese número.'}
        </p>
      ) : (
        <table className="w-full overflow-hidden rounded-xl bg-white text-left shadow-sm">
          <thead className="bg-cream text-sm text-slate-500 uppercase">
            <tr>
              <th className="px-5 py-3 font-semibold">Factura</th>
              <th className="px-5 py-3 font-semibold">Fecha</th>
              <th className="px-5 py-3 font-semibold">Cuenta</th>
              <th className="px-5 py-3 font-semibold">Cobró</th>
              <th className="px-5 py-3 font-semibold">Pago</th>
              <th className="px-5 py-3 text-right font-semibold">Total</th>
              <th className="px-5 py-3 font-semibold">Estado</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {visible.map((sale) => (
              <tr key={sale.id} className={sale.status === 'VOIDED' ? 'text-slate-400' : ''}>
                <td className="px-5 py-3 font-semibold tabular-nums">
                  <Link to={`/orders/${sale.id}`} className="text-brand hover:underline">
                    {String(sale.receiptNumber).padStart(6, '0')}
                  </Link>
                </td>
                <td className="px-5 py-3">{sale.paidAt && formatDateTime(sale.paidAt)}</td>
                <td className="px-5 py-3">{orderTitle(sale)}</td>
                <td className="px-5 py-3">{sale.paidByName}</td>
                <td className="px-5 py-3">{sale.paymentMethods || '—'}</td>
                <td
                  className={`px-5 py-3 text-right font-semibold tabular-nums ${
                    sale.status === 'VOIDED' ? 'line-through' : ''
                  }`}
                >
                  {formatMoney(sale.total)}
                </td>
                <td className="px-5 py-3">
                  {sale.status === 'VOIDED' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-sm font-semibold text-red-700">
                      <Ban className="h-4 w-4" aria-hidden /> Anulada
                    </span>
                  ) : (
                    <span className="rounded-full bg-success-soft px-2.5 py-1 text-sm font-semibold text-success">
                      Cobrada
                    </span>
                  )}
                </td>
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-2">
                    <Button variant="secondary" onClick={() => setViewing(sale)}>
                      <FileText className="h-5 w-5" aria-hidden /> Ver factura
                    </Button>
                    {canCharge && sale.status === 'PAID' && (
                      <Button variant="danger" onClick={() => startVoid(sale.id)}>
                        Anular
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-3 text-sm text-slate-500">Se muestran las últimas 100 ventas.</p>

      {viewing && (
        <ReceiptPreviewDialog
          orderId={viewing.id}
          receiptNumber={viewing.receiptNumber}
          onClose={() => setViewing(null)}
        />
      )}

      {voiding && (
        <VoidSaleDialog
          sale={voiding}
          onClose={() => setVoiding(null)}
          onVoided={({ reopenedOrderId }) => {
            setVoiding(null)
            if (reopenedOrderId) navigate(`/orders/${reopenedOrderId}`)
            else sales.reload()
          }}
        />
      )}
    </div>
  )
}

export default SalesPage
