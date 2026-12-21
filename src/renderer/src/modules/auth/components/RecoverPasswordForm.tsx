import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { recoverPasswordSchema, type RecoverPasswordInput } from '@shared/schemas/user.schema'
import Button from '@renderer/components/ui/Button'
import Field, { inputClass } from '@renderer/components/ui/Field'
import RecoveryCodeNotice from './RecoveryCodeNotice'

const recoverFormSchema = recoverPasswordSchema
  .extend({ confirmPassword: z.string() })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword']
  })

type RecoverFormValues = z.input<typeof recoverFormSchema>

// "¿Olvidaste tu contraseña?": username + recovery code + new password.
function RecoverPasswordForm({ onBack }: { onBack: () => void }): React.JSX.Element {
  const [newCode, setNewCode] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting }
  } = useForm<RecoverFormValues, unknown, RecoverPasswordInput & { confirmPassword: string }>({
    resolver: zodResolver(recoverFormSchema),
    defaultValues: { username: '', recoveryCode: '', password: '', confirmPassword: '' }
  })

  const onSubmit = async ({
    username,
    recoveryCode,
    password
  }: RecoverPasswordInput): Promise<void> => {
    const result = await window.api.auth.recoverPassword({ username, recoveryCode, password })
    if (!result.ok) {
      setError('root', { message: result.error })
      return
    }
    setNewCode(result.data.recoveryCode)
  }

  // The old code was just used up: show its replacement before going back to log in.
  if (newCode) {
    return (
      <div className="space-y-4">
        <p className="rounded-lg bg-success-soft px-4 py-3 text-success">
          Contraseña cambiada. Ya puedes entrar con la nueva.
        </p>
        <RecoveryCodeNotice
          code={newCode}
          continueLabel="Ir a iniciar sesión"
          onContinue={onBack}
        />
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <p className="text-slate-600">
        Usa el código de recuperación que anotaste al crear tu usuario.
      </p>
      <Field label="Usuario" htmlFor="recover-username" error={errors.username?.message}>
        <input
          id="recover-username"
          autoFocus
          autoComplete="username"
          className={inputClass}
          {...register('username')}
        />
      </Field>
      <Field
        label="Código de recuperación"
        htmlFor="recover-code"
        error={errors.recoveryCode?.message}
      >
        <input
          id="recover-code"
          autoComplete="off"
          placeholder="XXXX-XXXX-XXXX-XXXX"
          className={`${inputClass} font-mono uppercase`}
          {...register('recoveryCode')}
        />
      </Field>
      <Field label="Nueva contraseña" htmlFor="recover-password" error={errors.password?.message}>
        <input
          id="recover-password"
          type="password"
          autoComplete="new-password"
          className={inputClass}
          {...register('password')}
        />
      </Field>
      <Field
        label="Repite la contraseña"
        htmlFor="recover-confirm"
        error={errors.confirmPassword?.message}
      >
        <input
          id="recover-confirm"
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
        Cambiar contraseña
      </Button>

      <details className="text-sm text-slate-500">
        <summary className="cursor-pointer">No tengo el código</summary>
        <p className="mt-2">
          Pide a otro administrador que te cambie la contraseña en Configuración → Usuarios. Si no
          hay otro administrador, quien instaló el POS puede restablecerla desde el computador con
          la herramienta de recuperación.
        </p>
      </details>

      <button
        type="button"
        onClick={onBack}
        className="w-full text-center font-medium text-slate-600 hover:text-slate-900"
      >
        ← Volver a iniciar sesión
      </button>
    </form>
  )
}

export default RecoverPasswordForm
