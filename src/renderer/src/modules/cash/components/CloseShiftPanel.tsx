import type { ShiftSummary } from '@shared/types'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import CloseShiftForm from './CloseShiftForm'

const noSummary = null as ShiftSummary | null

// Loads the shift summary and shows the closing form.
function CloseShiftPanel({
  onClosed,
  onCancel
}: {
  onClosed: () => void
  onCancel?: () => void
}): React.JSX.Element {
  const summary = useIpcQuery(window.api.cash.summary, noSummary)

  if (summary.status === 'loading') return <p className="text-slate-500">Calculando…</p>
  if (summary.status === 'error' || !summary.data) {
    return <p className="text-red-700">Error: {summary.error}</p>
  }
  return <CloseShiftForm summary={summary.data} onClosed={onClosed} onCancel={onCancel} />
}

export default CloseShiftPanel
