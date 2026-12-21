import { inputClass } from '@renderer/components/ui/Field'

// Money typed as "5.000". Shared by the new delivery dialog and the fee dialog.
function DeliveryFeeField({
  value,
  onChange,
  autoFocus = false
}: {
  value: string
  onChange: (value: string) => void
  autoFocus?: boolean
}): React.JSX.Element {
  return (
    <div>
      <label htmlFor="delivery-fee" className="mb-1.5 block font-medium">
        Valor del domicilio
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-slate-500">
          $
        </span>
        <input
          id="delivery-fee"
          autoFocus={autoFocus}
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="5.000"
          className={`${inputClass} pl-9 text-lg tabular-nums`}
        />
      </div>
      <p className="mt-1 text-sm text-slate-500">
        Depende de la distancia. Es del domiciliario: no suma a las ventas del restaurante.
      </p>
    </div>
  )
}

export default DeliveryFeeField
