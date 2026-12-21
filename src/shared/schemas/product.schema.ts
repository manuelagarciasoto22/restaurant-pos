import { z } from 'zod'

// Optional text fields: blank means "not set" and is stored as null.
function blankToNull(value: string | null): string | null {
  return value || null
}

const money = z
  .number({ error: 'Debe ser un número' })
  .int('Sin centavos: el valor debe ser en pesos enteros')
  .min(0, 'No puede ser negativo')
  .max(100_000_000, 'El valor es demasiado alto')

// What the main process accepts. Money arrives already as integer pesos:
// turning "32.000" into 32000 is the form's job (see ProductFormDialog).
export const productInputSchema = z.object({
  categoryId: z.string().min(1, 'Elige una categoría'),
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(80, 'Máximo 80 caracteres'),
  description: z
    .string()
    .trim()
    .max(200, 'Máximo 200 caracteres')
    .nullable()
    .transform(blankToNull),
  price: money,
  cost: money.nullable(),
  sku: z.string().trim().max(30, 'Máximo 30 caracteres').nullable().transform(blankToNull),
  trackInventory: z.boolean(),
  // Below this the inventory screen marks the product as "bajo".
  minStock: z
    .number({ error: 'Debe ser un número' })
    .int('Debe ser un número entero')
    .min(0, 'No puede ser negativo')
    .max(1_000_000, 'Demasiado alto')
    .nullable()
})

export type ProductInput = z.infer<typeof productInputSchema>
