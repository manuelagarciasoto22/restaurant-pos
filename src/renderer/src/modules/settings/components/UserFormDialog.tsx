import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { userCreateSchema } from '@shared/schemas/user.schema'
import type { Role, User } from '@shared/types'
import Button from '@renderer/components/ui/Button'
import Dialog from '@renderer/components/ui/Dialog'
import Field, { inputClass } from '@renderer/components/ui/Field'

// Creating requires a password. Editing also accepts it blank, which the main
// process reads as "keep the current one" (userUpdateSchema).
const createFormSchema = userCreateSchema
const editFormSchema = userCreateSchema.extend({
  password: z.union([z.literal(''), userCreateSchema.shape.password])
})

type UserFormValues = z.input<typeof createFormSchema>

type UserFormDialogProps = {
  // Without a user the dialog creates a new one; with one, it edits it.
  user?: User
  roles: Role[]
  onClose: () => void
  onSaved: () => void
}

function UserFormDialog({ user, roles, onClose, onSaved }: UserFormDialogProps): React.JSX.Element {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting }
  } = useForm<UserFormValues>({
    resolver: zodResolver(user ? editFormSchema : createFormSchema),
    defaultValues: {
      name: user?.name ?? '',
      username: user?.username ?? '',
      roleId: user?.roleId ?? '',
      password: ''
    }
  })

  const onSubmit = async (input: UserFormValues): Promise<void> => {
    const result = user
      ? await window.api.users.update(user.id, input)
      : await window.api.users.create(input)

    if (!result.ok) {
      setError('root', { message: result.error })
      return
    }
    onSaved()
  }

  return (
    <Dialog title={user ? 'Editar usuario' : 'Nuevo usuario'} onClose={onClose}>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Field label="Nombre" htmlFor="user-name" error={errors.name?.message}>
          <input
            id="user-name"
            autoFocus
            autoComplete="off"
            className={inputClass}
            {...register('name')}
          />
        </Field>
        <Field label="Usuario" htmlFor="user-username" error={errors.username?.message}>
          <input
            id="user-username"
            autoComplete="off"
            placeholder="carlos"
            className={inputClass}
            {...register('username')}
          />
        </Field>
        <Field label="Rol" htmlFor="user-role" error={errors.roleId?.message}>
          <select id="user-role" className={inputClass} {...register('roleId')}>
            <option value="">Elige un rol…</option>
            {roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label={user ? 'Nueva contraseña (opcional)' : 'Contraseña'}
          htmlFor="user-password"
          error={errors.password?.message}
        >
          <input
            id="user-password"
            type="password"
            autoComplete="new-password"
            placeholder={user ? 'Déjala en blanco para no cambiarla' : ''}
            className={inputClass}
            {...register('password')}
          />
        </Field>

        {errors.root && (
          <p className="rounded-lg bg-red-50 px-4 py-3 text-red-700">{errors.root.message}</p>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            Guardar
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default UserFormDialog
