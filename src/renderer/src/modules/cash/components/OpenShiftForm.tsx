import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { openShiftSchema, type OpenShiftInput } from '@shared/schemas/cash.schema'
import Button from '@renderer/components/ui/Button'
import Field, { inputClass } from '@renderer/components/ui/Field'
import { moneyText } from '@renderer/lib/form'

const openShiftFormSchema = openShiftSchema.extend({ openingAmount: moneyText })

// CU-01: opening amount (can be 0) and the user's password again (RN-03, RN-04).
function OpenShiftForm({ onOpened }: { onOpened: () => void }): React.JSX.Element {
  const {
    register,
    handleSubmit,
    setError,
    resetField,
    formState: { errors, isSubmitting }
  } = useForm<z.input<typeof openShiftFormSchema>, unknown, OpenShiftInput>({
    resolver: zodResolver(openShiftFormSchema),
    defaultValues: { openingAmount: '0', password: '' }
  })

  const onSubmit = async (input: OpenShiftInput): Promise<void> => {
    const result = await window.api.cash.open(input)
    if (!result.ok) {
      resetField('password')
      setError('root', { message: result.error })
      return
    }
    onOpened()
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="max-w-md space-y-4 rounded-xl bg-white p-6 shadow-sm"
    >
      <div>
        <h2 className="text-xl font-bold">La caja está cerrada</h2>
        <p className="text-slate-600">Ábrela para empezar a vender.</p>
      </div>

      <Field
        label="Base inicial en efectivo"
        htmlFor="opening-amount"
        error={errors.openingAmount?.message}
      >
        <input
          id="opening-amount"
          inputMode="numeric"
          autoComplete="off"
          className={inputClass}
          {...register('openingAmount')}
        />
      </Field>
      <Field label="Tu contraseña" htmlFor="open-password" error={errors.password?.message}>
        <input
          id="open-password"
          type="password"
          autoComplete="current-password"
          className={inputClass}
          {...register('password')}
        />
      </Field>

      {errors.root && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{errors.root.message}</p>
      )}

      <Button type="submit" disabled={isSubmitting} className="w-full py-3 text-lg">
        Abrir caja
      </Button>
    </form>
  )
}

export default OpenShiftForm
