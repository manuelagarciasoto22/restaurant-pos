import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { setupAdminSchema, type SetupAdminInput } from '@shared/schemas/user.schema'
import type { SetupAdminResult } from '@shared/types'
import { useAppStore } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import Field, { inputClass } from '@renderer/components/ui/Field'
import AuthCard from '../components/AuthCard'
import RecoveryCodeNotice from '../components/RecoveryCodeNotice'

// Asking twice only matters here, in the form: the main process never sees the copy.
const setupFormSchema = setupAdminSchema
  .extend({ confirmPassword: z.string() })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword']
  })

type SetupFormValues = z.input<typeof setupFormSchema>

// Shown only once, on a fresh installation with no users.
function SetupAdminPage(): React.JSX.Element {
  const setSession = useAppStore((state) => state.setSession)
  const [created, setCreated] = useState<SetupAdminResult | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting }
  } = useForm<SetupFormValues, unknown, SetupAdminInput & { confirmPassword: string }>({
    resolver: zodResolver(setupFormSchema),
    defaultValues: { name: '', username: '', password: '', confirmPassword: '' }
  })

  const onSubmit = async ({ name, username, password }: SetupAdminInput): Promise<void> => {
    const result = await window.api.auth.setupAdmin({ name, username, password })
    if (!result.ok) {
      setError('root', { message: result.error })
      return
    }
    // Before entering, the recovery code is shown once to write it down.
    setCreated(result.data)
  }

  if (created) {
    return (
      <AuthCard subtitle="Administrador creado">
        <RecoveryCodeNotice
          code={created.recoveryCode}
          continueLabel="Entrar al POS"
          onContinue={() => setSession(created.session)}
        />
      </AuthCard>
    )
  }

  return (
    <AuthCard subtitle="Crea el usuario administrador">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Field label="Tu nombre" htmlFor="setup-name" error={errors.name?.message}>
          <input id="setup-name" autoFocus className={inputClass} {...register('name')} />
        </Field>
        <Field label="Usuario" htmlFor="setup-username" error={errors.username?.message}>
          <input
            id="setup-username"
            autoComplete="username"
            placeholder="manuela"
            className={inputClass}
            {...register('username')}
          />
        </Field>
        <Field label="Contraseña" htmlFor="setup-password" error={errors.password?.message}>
          <input
            id="setup-password"
            type="password"
            autoComplete="new-password"
            className={inputClass}
            {...register('password')}
          />
        </Field>
        <Field
          label="Repite la contraseña"
          htmlFor="setup-confirm"
          error={errors.confirmPassword?.message}
        >
          <input
            id="setup-confirm"
            type="password"
            autoComplete="new-password"
            className={inputClass}
            {...register('confirmPassword')}
          />
        </Field>

        {errors.root && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{errors.root.message}</p>
        )}

        <Button type="submit" disabled={isSubmitting} className="w-full py-3 text-lg">
          Crear y entrar
        </Button>
      </form>
    </AuthCard>
  )
}

export default SetupAdminPage
