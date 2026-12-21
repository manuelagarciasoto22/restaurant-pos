import { useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { useAppStore } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import { prepareLogo } from '@renderer/lib/logo-image'

// The logo is saved as soon as it is chosen (no "Guardar" needed): it appears in
// the side menu, the login screen and, if enabled, at the top of the receipts.
function LogoSettings(): React.JSX.Element {
  const business = useAppStore((state) => state.business)
  const setBusiness = useAppStore((state) => state.setBusiness)
  const fileInput = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const logo = business?.logo ?? null
  const onReceipt = business?.logoOnReceipt ?? true

  const save = async (next: { logo: string | null; logoOnReceipt: boolean }): Promise<void> => {
    setBusy(true)
    setError(null)
    const result = await window.api.settings.setLogo(next)
    setBusy(false)
    if (result.ok) setBusiness(result.data)
    else setError(result.error)
  }

  const choose = async (file: File | undefined): Promise<void> => {
    if (!file) return
    try {
      await save({ logo: await prepareLogo(file), logoOnReceipt: onReceipt })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se pudo usar esa imagen')
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <section className="max-w-xl rounded-xl bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold text-brand">Logo</h2>
      <div className="mt-4 flex items-center gap-5">
        <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-cream-dark bg-cream p-2">
          {logo ? (
            <img src={logo} alt="Logo actual" className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-center text-sm text-slate-500">Sin logo</span>
          )}
        </div>
        <div className="space-y-3">
          <p className="text-sm text-slate-500">
            PNG o JPG. Se ajusta solo al tamaño necesario. Un fondo transparente o blanco se ve
            mejor.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => fileInput.current?.click()} disabled={busy}>
              <ImagePlus className="h-5 w-5" aria-hidden /> {logo ? 'Cambiar logo' : 'Subir logo'}
            </Button>
            {logo && (
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => save({ logo: null, logoOnReceipt: onReceipt })}
              >
                <Trash2 className="h-5 w-5" aria-hidden /> Quitar
              </Button>
            )}
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            aria-label="Archivo del logo"
            onChange={(event) => choose(event.target.files?.[0])}
          />
        </div>
      </div>

      <label className="mt-5 flex items-center gap-3 font-medium">
        <input
          type="checkbox"
          checked={onReceipt}
          disabled={busy || !logo}
          onChange={(event) => save({ logo, logoOnReceipt: event.target.checked })}
          className="h-5 w-5 accent-brand"
        />
        Imprimir el logo en las facturas
      </label>
      <p className="mt-1 text-sm text-slate-500">
        Las impresoras de facturas imprimen en blanco y negro.
      </p>

      {error && <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-red-700">{error}</p>}
    </section>
  )
}

export default LogoSettings
