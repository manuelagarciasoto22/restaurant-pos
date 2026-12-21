import { useState } from 'react'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import Field, { inputClass } from '@renderer/components/ui/Field'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import RecoveryCodeNotice from '@renderer/modules/auth/components/RecoveryCodeNotice'

// The logged-in user's own recovery code: whether one exists, and a way to get a
// new one (for users created before codes existed, or if the paper was lost).
function RecoveryCodeCard(): React.JSX.Element {
  const hasCode = useIpcQuery(window.api.auth.hasRecoveryCode, false)
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [code, setCode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const close = (): void => {
    setOpen(false)
    setPassword('')
    setCode(null)
    setError(null)
    hasCode.reload()
  }

  const generate = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.auth.newRecoveryCode({ password })
    setBusy(false)
    setPassword('')
    if (!result.ok) {
      setError(result.error)
      return
    }
    setCode(result.data.recoveryCode)
  }

  return (
    <div
      className={`mb-6 flex items-center justify-between gap-4 rounded-xl p-5 ${
        hasCode.data ? 'bg-white shadow-sm' : 'bg-accent-soft ring-1 ring-amber-200'
      }`}
    >
      <div>
        <div className="font-semibold">Tu código de recuperación</div>
        <div className={hasCode.data ? 'text-slate-600' : 'text-brand-dark'}>
          {hasCode.status === 'loading'
            ? '…'
            : hasCode.data
              ? 'Ya tienes uno. Si perdiste el papel, genera otro: el anterior dejará de servir.'
              : 'No tienes código. Si olvidas tu contraseña no podrás recuperarla desde la app.'}
        </div>
      </div>
      <Button
        variant={hasCode.data ? 'secondary' : 'primary'}
        className="shrink-0"
        onClick={() => setOpen(true)}
      >
        {hasCode.data ? 'Generar uno nuevo' : 'Generar código'}
      </Button>

      {open && (
        <Dialog title="Código de recuperación" onClose={close}>
          {code ? (
            <RecoveryCodeNotice code={code} continueLabel="Listo" onContinue={close} />
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                generate()
              }}
              className="space-y-4"
            >
              <Field
                label="Confirma tu contraseña"
                htmlFor="recovery-password"
                error={error ?? undefined}
              >
                <input
                  id="recovery-password"
                  type="password"
                  autoFocus
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={inputClass}
                />
              </Field>
              <div className="flex justify-end gap-3">
                <Button variant="secondary" onClick={close}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={busy || !password}>
                  Generar
                </Button>
              </div>
            </form>
          )}
        </Dialog>
      )}
    </div>
  )
}

export default RecoveryCodeCard
