import { z } from 'zod'

export const voidSaleSchema = z.object({
  reason: z.string().trim().min(1, 'Escribe el motivo').max(120, 'Máximo 120 caracteres'),
  // Give the products back to stock (off when the food was already eaten).
  restock: z.boolean(),
  // Open a new bill with the same products to charge it again correctly.
  reopen: z.boolean(),
  // The administrator who authorizes it. Null username = the logged-in user.
  authorizer: z.object({
    username: z.string().trim().toLowerCase().min(1).nullable(),
    password: z.string().min(1, 'Escribe la contraseña')
  })
})

export type VoidSaleInput = z.input<typeof voidSaleSchema>
