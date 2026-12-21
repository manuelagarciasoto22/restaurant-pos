import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { loginSchema, type LoginInput } from '@shared/schemas/user.schema'
import { useAppStore } from '@renderer/app/app.store'
import Button from '@renderer/components/ui/Button'
import Field, { inputClass } from '@renderer/components/ui/Field'
import AuthCard from '../components/AuthCard'
import RecoverPasswordForm from '../components/RecoverPasswordForm'

function LoginPage(): React.JSX.Element {
  const [recovering, setRecovering] = useState(false)

  return recovering ? (
    <AuthCard subtitle="Recuperar contraseña">
      <RecoverPasswordForm onBack={() => setRecovering(false)} />
    </AuthCard>
  ) : (
    <AuthCard subtitle="Inicia sesión para continuar">
      <LoginForm onForgotPassword={() => setRecovering(true)} />
    </AuthCard>
  )
}

function LoginForm({ onForgotPassword }: { onForgotPassword: () => void }): React.JSX.Element {
  const setSession = useAppStore((state) => state.setSession)
  const {
    register,
    handleSubmit,
    setError,
    resetField,
    formState: { errors, isSubmitting }
  } = useForm<z.input<typeof loginSchema>, unknown, LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' }
  })

  const onSubmit = async (input: LoginInput): Promise<void> => {
    const result = await window.api.auth.login(input)
    if (!result.ok) {
      resetField('password')
      setError('root', { message: result.error })
      return
    }
    setSession(result.data)
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <Field label="Usuario" htmlFor="login-username" error={errors.username?.message}>
        <input
          id="login-username"
          autoFocus
          autoComplete="username"
          className={inputClass}
          {...register('username')}
        />
      </Field>
      <Field label="Contraseña" htmlFor="login-password" error={errors.password?.message}>
        <input
          id="login-password"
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
        Entrar
      </Button>

      <button
        type="button"
        onClick={onForgotPassword}
        className="w-full text-center font-medium text-slate-600 hover:text-slate-900"
      >
        ¿Olvidaste tu contraseña?
      </button>
    </form>
  )
}

export default LoginPage
