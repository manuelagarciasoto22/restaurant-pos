import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { CircleUserRound, HardDrive, Lock, LockOpen } from 'lucide-react'
import type { CashShift } from '@shared/types'
import { useAppStore } from '@renderer/app/app.store'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'

const noShift = null as CashShift | null

const dateFormatter = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  year: 'numeric'
})
const timeFormatter = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit' })

function useClock(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

// Always visible: date and time, that the app works locally, whether the cash
// drawer is open, and who is logged in.
function TopBar(): React.JSX.Element {
  const now = useClock()
  const session = useAppStore((state) => state.session)
  const shift = useIpcQuery(window.api.cash.current, noShift)
  const { pathname } = useLocation()
  const { reload } = shift

  // The drawer can be opened or closed on another screen: refresh on every move.
  useEffect(() => {
    reload()
  }, [pathname, reload])

  const open = shift.data !== null

  return (
    <header className="flex h-16 shrink-0 items-center justify-end gap-6 border-b border-cream-dark bg-white px-6">
      <span className="text-slate-600 tabular-nums">
        {dateFormatter.format(now)} · {timeFormatter.format(now)}
      </span>

      <span
        className="flex items-center gap-2 text-sm font-medium text-success"
        title="Todo se guarda en este computador. No necesita Internet."
      >
        <HardDrive className="h-4 w-4" aria-hidden />
        Local · sin Internet
      </span>

      {shift.status === 'ready' && (
        <Link
          to="/cash"
          className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold ${
            open ? 'bg-success-soft text-success' : 'bg-accent-soft text-brand-dark'
          }`}
        >
          {open ? (
            <LockOpen className="h-4 w-4" aria-hidden />
          ) : (
            <Lock className="h-4 w-4" aria-hidden />
          )}
          {open ? 'Caja abierta' : 'Caja cerrada'}
        </Link>
      )}

      <span className="flex items-center gap-2 font-medium">
        <CircleUserRound className="h-6 w-6 text-brand" aria-hidden />
        {session?.name}
      </span>
    </header>
  )
}

export default TopBar
