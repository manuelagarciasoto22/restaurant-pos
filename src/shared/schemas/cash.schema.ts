import { z } from 'zod'

const amount = z
  .number({ error: 'Debe ser un número' })
  .int('Sin centavos: el valor debe ser en pesos enteros')
  .min(0, 'No puede ser negativo')
  .max(100_000_000, 'El valor es demasiado alto')

// RN-03: opening and closing ask for the password again, even with a session open,
// so nobody can open or close the drawer on someone else's unattended session.
const password = z.string().min(1, 'Escribe tu contraseña')

export const openShiftSchema = z.object({
  openingAmount: amount, // RN-04: zero is allowed
  password
})

export const closeShiftSchema = z.object({
  countedCash: amount,
  password
})

export type OpenShiftInput = z.infer<typeof openShiftSchema>
export type CloseShiftInput = z.infer<typeof closeShiftSchema>
