import { useCallback } from 'react'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import PrintReceiptButton from '@renderer/modules/orders/components/PrintReceiptButton'

const noHtml = ''

// The receipt exactly as the printer gets it, to check what was sold and how it
// was paid without printing. The HTML comes from the main process (the same
// function that prints) and is shown in a sandboxed frame: no scripts run in it.
function ReceiptPreviewDialog({
  orderId,
  receiptNumber,
  onClose
}: {
  orderId: string
  receiptNumber: number | null
  onClose: () => void
}): React.JSX.Element {
  const fetchHtml = useCallback(() => window.api.printing.preview(orderId), [orderId])
  const preview = useIpcQuery(fetchHtml, noHtml)

  return (
    <Dialog title={`Factura N.º ${String(receiptNumber ?? 0).padStart(6, '0')}`} onClose={onClose}>
      {preview.status === 'loading' && <p className="text-slate-500">Cargando factura…</p>}
      {preview.status === 'error' && <p className="text-red-700">Error: {preview.error}</p>}
      {preview.status === 'ready' && (
        <div className="flex justify-center rounded-xl bg-cream p-4">
          <iframe
            title="Vista de la factura"
            sandbox=""
            srcDoc={preview.data}
            className="h-[60vh] w-[340px] rounded bg-white shadow"
          />
        </div>
      )}
      <div className="mt-5 flex justify-end gap-3">
        <div className="w-52">
          <PrintReceiptButton orderId={orderId} printed />
        </div>
        <Button variant="secondary" onClick={onClose}>
          Cerrar
        </Button>
      </div>
    </Dialog>
  )
}

export default ReceiptPreviewDialog
