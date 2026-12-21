import { useState } from 'react'
import Button from '@renderer/components/ui/Button'

type RecoveryCodeNoticeProps = {
  code: string
  continueLabel: string
  onContinue: () => void
}

// The code is shown only once and never stored in readable form, so the screen
// does not let the user continue until they confirm they wrote it down.
function RecoveryCodeNotice({
  code,
  continueLabel,
  onContinue
}: RecoveryCodeNoticeProps): React.JSX.Element {
  const [confirmed, setConfirmed] = useState(false)

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">Tu código de recuperación</h2>
        <p className="mt-1 text-slate-600">
          Si olvidas tu contraseña, con este código puedes crear una nueva. Anótalo en papel y
          guárdalo en un lugar seguro, fuera del computador.
        </p>
      </div>

      <div className="rounded-xl bg-brand px-4 py-5 text-center font-mono text-2xl font-bold tracking-widest text-white select-all">
        {code}
      </div>

      <p className="rounded-lg bg-accent-soft px-4 py-3 text-sm text-brand-dark">
        Solo se muestra esta vez. Sirve una sola vez: al usarlo, la app te dará uno nuevo.
      </p>

      <label className="flex items-center gap-3 font-medium">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          className="h-5 w-5 accent-brand"
        />
        Ya lo anoté
      </label>

      <Button className="w-full py-3 text-lg" disabled={!confirmed} onClick={onContinue}>
        {continueLabel}
      </Button>
    </div>
  )
}

export default RecoveryCodeNotice
