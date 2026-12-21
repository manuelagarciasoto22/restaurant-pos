import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { businessInputSchema, type BusinessInput } from '@shared/schemas/business.schema'
import { useAppStore } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import Field, { inputClass } from '@renderer/components/ui/Field'
import { formatPercent, percentText } from '@renderer/lib/form'
import LogoSettings from '../components/LogoSettings'

// Percentages are typed as "19" or "8,5" and sent as basis points.
const businessFormSchema = businessInputSchema.extend({
  taxRateBp: percentText,
  tipRateBp: percentText,
  dayEndHour: z.string().transform(Number)
})

// 0 = midnight. A bar that closes at 2 a.m. picks 6 a.m. or so.
const dayEndOptions = Array.from({ length: 13 }, (_, hour) => ({
  value: String(hour),
  label:
    hour === 0
      ? '12:00 a. m. (medianoche)'
      : hour === 12
        ? '12:00 p. m. (mediodía)'
        : `${hour}:00 a. m.`
}))

type BusinessFormValues = z.input<typeof businessFormSchema>

function BusinessSettingsPage(): React.JSX.Element {
  const business = useAppStore((state) => state.business)
  const setBusiness = useAppStore((state) => state.setBusiness)
  const [saved, setSaved] = useState(false)

  const toFormValues = (data: typeof business): BusinessFormValues => ({
    name: data?.name ?? '',
    nit: data?.nit ?? '',
    phone: data?.phone ?? '',
    address: data?.address ?? '',
    email: data?.email ?? '',
    social: data?.social ?? '',
    taxEnabled: data?.taxEnabled ?? false,
    taxRateBp: formatPercent(data?.taxRateBp ?? 1900),
    tipEnabled: data?.tipEnabled ?? true,
    tipRateBp: formatPercent(data?.tipRateBp ?? 1000),
    useTables: data?.useTables ?? true,
    dayEndHour: String(data?.dayEndHour ?? 0)
  })

  const {
    register,
    handleSubmit,
    setError,
    reset,
    control,
    formState: { errors, isSubmitting, isDirty }
  } = useForm<BusinessFormValues, unknown, BusinessInput>({
    resolver: zodResolver(businessFormSchema),
    defaultValues: toFormValues(business)
  })
  const taxEnabled = useWatch({ control, name: 'taxEnabled' })
  const tipEnabled = useWatch({ control, name: 'tipEnabled' })

  const onSubmit = async (input: BusinessInput): Promise<void> => {
    setSaved(false)
    const result = await window.api.settings.updateBusiness(input)
    if (!result.ok) {
      setError('root', { message: result.error })
      return
    }
    setBusiness(result.data)
    reset(toFormValues(result.data))
    setSaved(true)
  }

  return (
    <div className="space-y-6">
      <LogoSettings />
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="max-w-xl space-y-6 rounded-xl bg-white p-6 shadow-sm"
      >
        <Field label="Nombre del negocio" htmlFor="business-name" error={errors.name?.message}>
          <input
            id="business-name"
            autoComplete="off"
            className={inputClass}
            {...register('name')}
          />
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="NIT (opcional)" htmlFor="business-nit" error={errors.nit?.message}>
            <input
              id="business-nit"
              autoComplete="off"
              className={inputClass}
              {...register('nit')}
            />
          </Field>
          <Field label="Teléfono (opcional)" htmlFor="business-phone" error={errors.phone?.message}>
            <input
              id="business-phone"
              autoComplete="off"
              className={inputClass}
              {...register('phone')}
            />
          </Field>
        </div>
        <Field
          label="Dirección (opcional)"
          htmlFor="business-address"
          error={errors.address?.message}
        >
          <input
            id="business-address"
            autoComplete="off"
            className={inputClass}
            {...register('address')}
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Correo (opcional)" htmlFor="business-email" error={errors.email?.message}>
            <input
              id="business-email"
              type="email"
              autoComplete="off"
              className={inputClass}
              {...register('email')}
            />
          </Field>
          <Field
            label="Redes sociales (opcional)"
            htmlFor="business-social"
            error={errors.social?.message}
          >
            <input
              id="business-social"
              autoComplete="off"
              placeholder="@turestaurante"
              className={inputClass}
              {...register('social')}
            />
          </Field>
        </div>
        <p className="text-sm text-slate-500">
          Estos datos salen en el encabezado de las facturas. El nombre también se ve en el menú y
          en la pantalla de inicio de sesión.
        </p>

        <fieldset className="space-y-4 border-t border-slate-200 pt-5">
          <legend className="sr-only">Forma de trabajo</legend>
          <div>
            <label className="flex items-center gap-3 text-lg font-medium">
              <input type="checkbox" className="h-5 w-5 accent-brand" {...register('useTables')} />
              Trabajar con mesas
            </label>
            <p className="mt-1 text-sm text-slate-500">
              Desmárcalo si no asignan mesas (por ejemplo, un bar): la pantalla Mesas se vuelve
              &quot;Cuentas&quot;, y cada cuenta es para comer en el lugar, recoger o domicilio.
            </p>
          </div>
          <Field
            label="El día de trabajo termina a las"
            htmlFor="day-end-hour"
            error={errors.dayEndHour?.message}
          >
            <select
              id="day-end-hour"
              className={`${inputClass} max-w-72`}
              {...register('dayEndHour')}
            >
              {dayEndOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <p className="-mt-2 text-sm text-slate-500">
            Si cierran después de medianoche, escoge una hora en que ya estén cerrados (ej. 6:00 a.
            m.): una venta a la 1:00 a. m. cuenta para el día anterior en &quot;Hoy&quot;,
            &quot;Ayer&quot; y en los reportes por día. La caja se cierra cuando ustedes decidan.
          </p>
        </fieldset>

        <fieldset className="space-y-3 border-t border-slate-200 pt-5">
          <legend className="sr-only">Impuesto</legend>
          <label className="flex items-center gap-3 text-lg font-medium">
            <input type="checkbox" className="h-5 w-5 accent-brand" {...register('taxEnabled')} />
            Cobrar impuesto (IVA)
          </label>
          <p className="text-sm text-slate-500">
            Los precios de los productos no incluyen el impuesto: se suma al final de la cuenta.
          </p>
          {taxEnabled && (
            <Field label="Tarifa (%)" htmlFor="tax-rate" error={errors.taxRateBp?.message}>
              <input
                id="tax-rate"
                inputMode="decimal"
                className={`${inputClass} max-w-32`}
                {...register('taxRateBp')}
              />
            </Field>
          )}
        </fieldset>

        <fieldset className="space-y-3 border-t border-slate-200 pt-5">
          <legend className="sr-only">Propina</legend>
          <label className="flex items-center gap-3 text-lg font-medium">
            <input type="checkbox" className="h-5 w-5 accent-brand" {...register('tipEnabled')} />
            Sugerir propina
          </label>
          <p className="text-sm text-slate-500">
            El cliente decide si la incluye. Se calcula sobre los productos, sin el impuesto.
          </p>
          {tipEnabled && (
            <Field
              label="Porcentaje sugerido (%)"
              htmlFor="tip-rate"
              error={errors.tipRateBp?.message}
            >
              <input
                id="tip-rate"
                inputMode="decimal"
                className={`${inputClass} max-w-32`}
                {...register('tipRateBp')}
              />
            </Field>
          )}
        </fieldset>

        {errors.root && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{errors.root.message}</p>
        )}
        {saved && !isDirty && (
          <p className="rounded-lg bg-success-soft px-4 py-3 text-success">Cambios guardados.</p>
        )}

        <div className="flex justify-end">
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            Guardar cambios
          </Button>
        </div>
      </form>
    </div>
  )
}

export default BusinessSettingsPage
