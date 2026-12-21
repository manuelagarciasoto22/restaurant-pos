import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import type { Business } from '@shared/types'
import { useAppStore } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import Field, { inputClass } from '@renderer/components/ui/Field'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'

type PrintingFormValues = {
  printerName: string
  paperWidthMm: '58' | '80'
  receiptFooter: string
  receiptExtraMm: string
  printMode: 'escpos' | 'driver'
}

const noPrinters: string[] = []

function toFormValues(business: Business | null): PrintingFormValues {
  return {
    printerName: business?.printerName ?? '',
    paperWidthMm: business?.paperWidthMm === 58 ? '58' : '80',
    receiptFooter: business?.receiptFooter ?? '',
    receiptExtraMm: String(business?.receiptExtraMm ?? 35),
    printMode: business?.printMode ?? 'escpos'
  }
}

function PrintingSettingsPage(): React.JSX.Element {
  const business = useAppStore((state) => state.business)
  const setBusiness = useAppStore((state) => state.setBusiness)
  const printers = useIpcQuery(window.api.printing.printers, noPrinters)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [testing, setTesting] = useState(false)

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { isSubmitting, isDirty }
  } = useForm<PrintingFormValues>({ defaultValues: toFormValues(business) })
  const printMode = useWatch({ control, name: 'printMode' })

  const onSubmit = async (values: PrintingFormValues): Promise<void> => {
    setMessage(null)
    const extra = values.receiptExtraMm.trim()
    if (!/^\d{1,3}$/.test(extra)) {
      setMessage({ ok: false, text: 'Escribe el espacio extra en milímetros, por ejemplo 40' })
      return
    }
    const result = await window.api.settings.updatePrinting({
      receiptExtraMm: Number(extra),
      printMode: values.printMode,
      printerName: values.printerName || null,
      paperWidthMm: values.paperWidthMm === '58' ? 58 : 80,
      receiptFooter: values.receiptFooter
    })
    if (!result.ok) {
      setMessage({ ok: false, text: result.error })
      return
    }
    setBusiness(result.data)
    reset(toFormValues(result.data))
    setMessage({ ok: true, text: 'Cambios guardados.' })
  }

  const printTest = async (): Promise<void> => {
    setTesting(true)
    setMessage(null)
    const result = await window.api.printing.test()
    setTesting(false)
    setMessage(
      result.ok
        ? { ok: true, text: 'Página de prueba enviada.' }
        : { ok: false, text: result.error }
    )
  }

  // A printer saved earlier may have been uninstalled; keep it visible in the list.
  const printerOptions =
    business?.printerName && !printers.data.includes(business.printerName)
      ? [business.printerName, ...printers.data]
      : printers.data

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="max-w-xl space-y-5 rounded-xl bg-white p-6 shadow-sm"
    >
      <Field label="Impresora de facturas" htmlFor="printer-name">
        <select id="printer-name" className={inputClass} {...register('printerName')}>
          <option value="">Sin impresora</option>
          {printerOptions.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </Field>
      {printers.status === 'error' && (
        <p className="text-sm text-red-700">No se pudo leer la lista de impresoras.</p>
      )}
      <p className="text-sm text-slate-500">
        Son las impresoras instaladas en Windows. Para probar sin impresora, elige &quot;Microsoft
        Print to PDF&quot;.
      </p>

      <Field label="Ancho del papel" htmlFor="paper-width">
        <select id="paper-width" className={`${inputClass} max-w-48`} {...register('paperWidthMm')}>
          <option value="80">80 mm</option>
          <option value="58">58 mm</option>
        </select>
      </Field>

      <fieldset className="space-y-2">
        <legend className="mb-1 font-medium">Forma de imprimir</legend>
        <label className="flex items-start gap-3 rounded-xl border-2 border-cream-dark p-3">
          <input
            type="radio"
            value="escpos"
            className="mt-1 h-5 w-5 accent-brand"
            {...register('printMode')}
          />
          <span>
            <span className="font-medium">Directo a impresora térmica (recomendado)</span>
            <span className="block text-sm text-slate-500">
              Para impresoras de facturas (Digital POS, Epson, Xprinter, 3nStar…). La impresora
              corta sola justo después del texto, sin importar la configuración de Windows.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-3 rounded-xl border-2 border-cream-dark p-3">
          <input
            type="radio"
            value="driver"
            className="mt-1 h-5 w-5 accent-brand"
            {...register('printMode')}
          />
          <span>
            <span className="font-medium">Por Windows</span>
            <span className="block text-sm text-slate-500">
              Para impresoras normales o &quot;Microsoft Print to PDF&quot;.
            </span>
          </span>
        </label>
      </fieldset>

      <Field label="Mensaje al final de la factura" htmlFor="receipt-footer">
        <input
          id="receipt-footer"
          maxLength={120}
          className={inputClass}
          {...register('receiptFooter')}
        />
      </Field>

      {printMode === 'driver' && (
        <>
          <Field label="Avance del papel antes del corte (mm)" htmlFor="receipt-extra">
            <input
              id="receipt-extra"
              inputMode="numeric"
              autoComplete="off"
              className={`${inputClass} max-w-32`}
              {...register('receiptExtraMm')}
            />
          </Field>
          <p className="-mt-3 text-sm text-slate-500">
            El cortador está unos centímetros más arriba que donde se imprime. Si el final de una
            factura sale al principio de la siguiente, sube este número de 5 en 5 e imprime la
            prueba: está bien cuando &quot;FIN DE LA PRUEBA&quot; sale completo en el mismo papel.
            Si sobra mucho papel en blanco al final, bájalo.
          </p>
        </>
      )}

      {message && (
        <p
          className={`rounded-lg px-4 py-3 ${message.ok ? 'bg-success-soft text-success' : 'bg-red-50 text-red-700'}`}
        >
          {message.text}
        </p>
      )}

      <div className="flex justify-between">
        <Button
          variant="secondary"
          disabled={testing || isDirty || !business?.printerName}
          onClick={printTest}
        >
          Imprimir prueba
        </Button>
        <Button type="submit" disabled={isSubmitting || !isDirty}>
          Guardar cambios
        </Button>
      </div>
    </form>
  )
}

export default PrintingSettingsPage
