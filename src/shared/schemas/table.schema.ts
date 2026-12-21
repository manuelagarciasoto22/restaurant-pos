import { z } from 'zod'

export const tableInputSchema = z.object({
  // Free text so each restaurant names them its own way: "Mesa 5", "Barra 1", "Terraza A".
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(30, 'Máximo 30 caracteres'),
  capacity: z
    .number({ error: 'Debe ser un número' })
    .int('Debe ser un número entero')
    .min(1, 'Mínimo 1 persona')
    .max(50, 'Máximo 50 personas')
    .nullable(),
  // Optional area to group tables: "Salón", "Terraza", "Segundo piso".
  zone: z
    .string()
    .trim()
    .max(30, 'Máximo 30 caracteres')
    .nullish()
    .transform((value) => value || null)
})

export type TableInput = z.input<typeof tableInputSchema>
