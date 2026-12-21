import { z } from 'zod'

const name = z.string().trim().min(1, 'El nombre es obligatorio').max(60, 'Máximo 60 caracteres')

const username = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Mínimo 3 caracteres')
  .max(30, 'Máximo 30 caracteres')
  .regex(/^[a-z0-9._-]+$/, 'Solo letras sin tildes, números, punto, guion y guion bajo')

const password = z.string().min(6, 'Mínimo 6 caracteres').max(100, 'Máximo 100 caracteres')

export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, 'Escribe tu usuario'),
  password: z.string().min(1, 'Escribe tu contraseña')
})

// First run: the person installing the POS creates the administrator.
export const setupAdminSchema = z.object({ name, username, password })

export const userCreateSchema = z.object({
  name,
  username,
  roleId: z.string().min(1, 'Elige un rol'),
  password
})

// Editing: a blank password means "keep the current one".
export const userUpdateSchema = z.object({
  name,
  username,
  roleId: z.string().min(1, 'Elige un rol'),
  password: z
    .string()
    .transform((value) => value || null)
    .pipe(password.nullable())
})

// "¿Olvidaste tu contraseña?": the one-time code written down when it was generated.
export const recoverPasswordSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, 'Escribe tu usuario'),
  recoveryCode: z.string().trim().min(1, 'Escribe tu código de recuperación'),
  password
})

// Generating a new code asks for the current password, like opening the cash drawer.
export const newRecoveryCodeSchema = z.object({
  password: z.string().min(1, 'Escribe tu contraseña')
})

export type LoginInput = z.infer<typeof loginSchema>
export type SetupAdminInput = z.infer<typeof setupAdminSchema>
export type UserCreateInput = z.infer<typeof userCreateSchema>
export type UserUpdateInput = z.input<typeof userUpdateSchema>
export type RecoverPasswordInput = z.infer<typeof recoverPasswordSchema>
export type NewRecoveryCodeInput = z.infer<typeof newRecoveryCodeSchema>
