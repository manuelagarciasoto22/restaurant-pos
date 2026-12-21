import { useCallback } from 'react'
import type { InventoryItem, InventoryMovement, InventoryMovementType } from '@shared/types'
import Dialog from '@renderer/components/ui/Dialog'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import { formatDateTime } from '@renderer/lib/format'

const typeLabels: Record<InventoryMovementType, string> = {
  INITIAL: 'Conteo inicial',
  PURCHASE: 'Entrada',
  SALE: 'Venta',
  ADJUSTMENT: 'Ajuste',
  WASTE: 'Desperdicio',
  RETURN: 'Devolución'
}

const noMovements: InventoryMovement[] = []

// The product's history, newest first, like a bank statement.
function MovementsDialog({
  product,
  onClose
}: {
  product: InventoryItem
  onClose: () => void
}): React.JSX.Element {
  const fetchMovements = useCallback(() => window.api.inventory.movements(product.id), [product.id])
  const movements = useIpcQuery(fetchMovements, noMovements)

  return (
    <Dialog title={`Movimientos: ${product.name}`} size="lg" onClose={onClose}>
      {movements.status === 'loading' && <p className="text-slate-500">Cargando…</p>}
      {movements.status === 'error' && <p className="text-red-700">Error: {movements.error}</p>}
      {movements.status === 'ready' && movements.data.length === 0 && (
        <p className="text-slate-500">Todavía no hay movimientos.</p>
      )}
      {movements.data.length > 0 && (
        <div className="max-h-[60vh] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-white text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Fecha</th>
                <th className="pb-2 font-medium">Movimiento</th>
                <th className="pb-2 text-right font-medium">Cant.</th>
                <th className="pb-2 text-right font-medium">Queda</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {movements.data.map((movement) => (
                <tr key={movement.id}>
                  <td className="py-2 align-top whitespace-nowrap">
                    {formatDateTime(movement.createdAt)}
                  </td>
                  <td className="py-2 align-top">
                    <div className="font-medium">
                      {typeLabels[movement.type]}
                      {movement.receiptNumber !== null &&
                        ` · Factura ${String(movement.receiptNumber).padStart(6, '0')}`}
                    </div>
                    <div className="text-slate-500">
                      {movement.createdByName}
                      {movement.reason && ` · ${movement.reason}`}
                    </div>
                  </td>
                  <td
                    className={`py-2 text-right align-top font-semibold ${
                      movement.quantity < 0 ? 'text-red-700' : 'text-success'
                    }`}
                  >
                    {movement.quantity > 0 ? `+${movement.quantity}` : movement.quantity}
                  </td>
                  <td className="py-2 text-right align-top">{movement.stockAfter}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  )
}

export default MovementsDialog
