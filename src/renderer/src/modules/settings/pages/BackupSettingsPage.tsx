import { useState } from 'react'
import type { BackupFile, BackupOverview, BackupReason } from '@shared/types'
import { useAppStore } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import Field, { inputClass } from '@renderer/components/ui/Field'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'
import { formatDateTime } from '@renderer/lib/format'

const noOverview = null as BackupOverview | null

const reasonLabels: Record<BackupReason, string> = {
  auto: 'Automática',
  manual: 'Manual',
  'antes-de-actualizar': 'Antes de actualizar',
  'antes-de-restaurar': 'Antes de restaurar'
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`
}

type Message = { ok: boolean; text: string } | null
// What the restore dialog is about: a backup from the list, or a file to pick.
type RestoreTarget = BackupFile | 'file' | null

function BackupSettingsPage(): React.JSX.Element {
  const business = useAppStore((state) => state.business)
  const setBusiness = useAppStore((state) => state.setBusiness)
  const overview = useIpcQuery(window.api.backup.overview, noOverview)
  const [message, setMessage] = useState<Message>(null)
  const [busy, setBusy] = useState(false)
  const [restoreTarget, setRestoreTarget] = useState<RestoreTarget>(null)

  const run = async (action: () => Promise<Message>): Promise<void> => {
    setBusy(true)
    setMessage(null)
    const result = await action()
    setBusy(false)
    if (result) setMessage(result)
    await overview.reload()
  }

  const saveSettings = (changes: {
    backupDir?: string | null
    backupKeep?: number
    autoBackup?: boolean
  }): Promise<void> =>
    run(async () => {
      const result = await window.api.backup.updateSettings({
        backupDir: business?.backupDir ?? null,
        backupKeep: business?.backupKeep ?? 7,
        autoBackup: business?.autoBackup ?? true,
        ...changes
      })
      if (!result.ok) return { ok: false, text: result.error }
      setBusiness(result.data)
      return { ok: true, text: 'Cambios guardados.' }
    })

  const createNow = (): Promise<void> =>
    run(async () => {
      const result = await window.api.backup.create()
      return result.ok ? { ok: true, text: 'Copia creada.' } : { ok: false, text: result.error }
    })

  const chooseDir = (): Promise<void> =>
    run(async () => {
      const result = await window.api.backup.chooseDir()
      if (!result.ok) return { ok: false, text: result.error }
      if (!result.data) return null // cancelled
      await saveSettings({ backupDir: result.data })
      return null
    })

  if (overview.status === 'loading') return <p className="text-slate-500">Cargando copias…</p>
  if (overview.status === 'error' || !overview.data) {
    return <p className="text-red-700">Error: {overview.error}</p>
  }
  const { dir, isDefaultDir, backups } = overview.data

  return (
    <div className="max-w-3xl space-y-6">
      <section className="space-y-4 rounded-xl bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">Copias de seguridad</h2>
            <p className="text-slate-600">
              {backups[0]
                ? `Última copia: ${formatDateTime(backups[0].createdAt)}`
                : 'Todavía no hay copias.'}
            </p>
          </div>
          <Button disabled={busy} onClick={createNow} className="shrink-0">
            Crear copia ahora
          </Button>
        </div>

        <div className="rounded-lg bg-cream p-4">
          <div className="text-sm font-medium text-slate-500">Carpeta</div>
          <div className="font-mono text-sm break-all">{dir}</div>
          {isDefaultDir && (
            <p className="mt-2 text-sm text-brand-dark">
              Está en el mismo disco que el POS: si el computador se daña, se pierden también las
              copias. Te recomiendo elegir una USB o una carpeta de OneDrive o Google Drive.
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" disabled={busy} onClick={chooseDir}>
              Cambiar carpeta
            </Button>
            {!isDefaultDir && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => saveSettings({ backupDir: null })}
              >
                Usar la predeterminada
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const result = await window.api.backup.openDir()
                  return result.ok ? null : { ok: false, text: result.error }
                })
              }
            >
              Abrir carpeta
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-3 font-medium">
            <input
              type="checkbox"
              checked={business?.autoBackup ?? true}
              disabled={busy}
              onChange={(event) => saveSettings({ autoBackup: event.target.checked })}
              className="h-5 w-5 accent-brand"
            />
            Copia automática una vez al día
          </label>
          <label className="flex items-center gap-3 font-medium">
            Guardar las últimas
            <select
              value={business?.backupKeep ?? 7}
              disabled={busy}
              onChange={(event) => saveSettings({ backupKeep: Number(event.target.value) })}
              className="rounded-lg border border-slate-300 px-3 py-2"
            >
              {[3, 7, 14, 30].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            copias
          </label>
        </div>

        {message && (
          <p
            className={`rounded-lg px-4 py-3 ${message.ok ? 'bg-success-soft text-success' : 'bg-red-50 text-red-700'}`}
          >
            {message.text}
          </p>
        )}
      </section>

      <section className="rounded-xl bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-xl font-bold">Restaurar</h2>
          <Button variant="secondary" disabled={busy} onClick={() => setRestoreTarget('file')}>
            Restaurar desde un archivo…
          </Button>
        </div>
        {backups.length === 0 ? (
          <p className="text-slate-500">No hay copias en esta carpeta.</p>
        ) : (
          <ul className="divide-y divide-slate-200">
            {backups.map((backup) => (
              <li key={backup.fileName} className="flex items-center gap-4 py-3">
                <div className="flex-1">
                  <div className="font-medium">{formatDateTime(backup.createdAt)}</div>
                  <div className="text-sm text-slate-500">
                    {backup.reason ? reasonLabels[backup.reason] : 'Copia'} ·{' '}
                    {formatSize(backup.sizeBytes)}
                  </div>
                </div>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setRestoreTarget(backup)}
                >
                  Restaurar
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {restoreTarget && (
        <RestoreDialog target={restoreTarget} onClose={() => setRestoreTarget(null)} />
      )}
    </div>
  )
}

// Restoring replaces everything with the copy: what happened after it is lost.
// It asks for the password and says so plainly before doing it.
function RestoreDialog({
  target,
  onClose
}: {
  target: BackupFile | 'file'
  onClose: () => void
}): React.JSX.Element {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  const restore = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.backup.restore({
      fileName: target === 'file' ? null : target.fileName,
      password
    })
    setBusy(false)
    setPassword('')
    if (!result.ok) setError(result.error)
    else if (result.data.restored) setDone(true)
  }

  if (done) {
    return (
      <Dialog title="Copia restaurada" onClose={() => undefined}>
        <p className="text-lg">
          La aplicación se va a cerrar para cargar la copia. Si no se vuelve a abrir sola, ábrela de
          nuevo.
        </p>
      </Dialog>
    )
  }

  return (
    <Dialog title="Restaurar copia" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          restore()
        }}
        className="space-y-4"
      >
        <p className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
          {target === 'file' ? (
            'Vas a elegir un archivo de copia. '
          ) : (
            <>
              Se volverá al estado del <strong>{formatDateTime(target.createdAt)}</strong>.{' '}
            </>
          )}
          Todo lo que se registró después (ventas, cambios) se perderá. Antes de restaurar se guarda
          una copia del estado actual, por si necesitas volver.
        </p>
        <Field label="Tu contraseña" htmlFor="restore-password" error={error ?? undefined}>
          <input
            id="restore-password"
            type="password"
            autoFocus
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={busy || !password} variant="dangerSolid">
            {target === 'file' ? 'Elegir archivo y restaurar' : 'Restaurar'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default BackupSettingsPage
