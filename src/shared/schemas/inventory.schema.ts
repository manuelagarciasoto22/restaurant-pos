import { z } from 'zod'

// What the administrator can record by hand. Sales are recorded automatically
// when a bill is charged, never from here.
//   PURCHASE: merchandise arrived (+)       WASTE: spoiled, broken, expired (−)
//   RETURN:   back into stock (+)           COUNT: physical count; the app works out
//                                                   the difference itself
export const recordMovementSchema = z
  .object({
    productId: z.string().min(1),
    kind: z.enum(['PURCHASE', 'WASTE', 'RETURN', 'COUNT']),
    quantity: z
      .number({ error: 'Debe ser un número' })
      .int('Debe ser un número entero')
      .min(0, 'No puede ser negativo')
      .max(1_000_000, 'Demasiado alto'),
    reason: z
      .string()
      .trim()
      .max(120, 'Máximo 120 caracteres')
      .nullable()
      .transform((value) => value || null)
  })
  .refine((data) => data.kind === 'COUNT' || data.quantity > 0, {
    message: 'La cantidad debe ser mayor que cero',
    path: ['quantity']
  })
  // Losses must say why, so the owner can tell a broken bottle from a missing one.
  .refine((data) => data.kind !== 'WASTE' || data.reason !== null, {
    message: 'Escribe el motivo',
    path: ['reason']
  })

export type RecordMovementInput = z.input<typeof recordMovementSchema>
