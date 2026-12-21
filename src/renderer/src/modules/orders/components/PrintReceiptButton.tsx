import { useState } from 'react'
import Button from '@renderer/components/ui/Button'

type PrintReceiptButtonProps = {
  orderId: string
  // After the first print, the button says "Reimprimir" and the receipt says COPIA.
  printed: boolean
  onPrinted?: () => void
  className?: string
}

// RN-30/31: printing is offered but optional; a failure only shows a message,
// the sale is already saved.
function PrintReceiptButton({
  orderId,
  printed,
  onPrinted,
  className = ''
}: PrintReceiptButtonProps): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const print = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.printing.receipt(orderId)
    setBusy(false)
    if (!result.ok) setError(result.error)
    else onPrinted?.()
  }

  return (
    <div className={className}>
      <Button variant="secondary" className="w-full" disabled={busy} onClick={print}>
        {busy ? 'Imprimiendo…' : printed ? 'Reimprimir factura' : 'Imprimir factura'}
      </Button>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  )
}

export default PrintReceiptButton
