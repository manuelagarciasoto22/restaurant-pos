import { z } from 'zod'

export const modifierInputSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(40, 'Máximo 40 caracteres'),
  // 0 = an indication without cost ("Sin cebolla").
  price: z
    .number({ error: 'Debe ser un número' })
    .int('Sin centavos: el valor debe ser en pesos enteros')
    .min(0, 'No puede ser negativo')
    .max(10_000_000, 'El valor es demasiado alto'),
  categoryIds: z.array(z.string().min(1)).max(100)
})

// The additions of one order line, all optional (both lists can be empty):
// configured ones by id, and others typed at the moment with their price.
export const itemModifiersSchema = z.object({
  modifierIds: z.array(z.string().min(1)).max(30, 'Máximo 30 adiciones'),
  custom: z
    .array(
      z.object({
        name: z.string().trim().min(1, 'Escribe qué es').max(40, 'Máximo 40 caracteres'),
        price: z
          .number({ error: 'Escribe el valor' })
          .int('Sin centavos: el valor debe ser en pesos enteros')
          .min(0, 'No puede ser negativo')
          .max(10_000_000, 'El valor es demasiado alto')
      })
    )
    .max(10, 'Máximo 10 adiciones escritas')
})

export type ItemModifiersInput = z.input<typeof itemModifiersSchema>

export type ModifierInput = z.infer<typeof modifierInputSchema>
