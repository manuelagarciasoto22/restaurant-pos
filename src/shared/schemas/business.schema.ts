import { z } from 'zod'

// Rates are basis points: 1900 = 19 %, 850 = 8,5 %.
const rateBp = (max: number, message: string): z.ZodNumber =>
  z.number({ error: 'Debe ser un número' }).int().min(0, 'No puede ser negativo').max(max, message)

function blankToNull(value: string | null): string | null {
  return value || null
}

export const businessInputSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(60, 'Máximo 60 caracteres'),
  nit: z.string().trim().max(30, 'Máximo 30 caracteres').nullable().transform(blankToNull),
  phone: z.string().trim().max(30, 'Máximo 30 caracteres').nullable().transform(blankToNull),
  address: z.string().trim().max(100, 'Máximo 100 caracteres').nullable().transform(blankToNull),
  email: z
    .union([z.literal(''), z.email('Correo no válido').max(80, 'Máximo 80 caracteres')])
    .nullish()
    .transform((value) => value || null),
  social: z
    .string()
    .trim()
    .max(60, 'Máximo 60 caracteres')
    .nullish()
    .transform((value) => value || null),
  taxEnabled: z.boolean(),
  taxRateBp: rateBp(10_000, 'Máximo 100 %'),
  tipEnabled: z.boolean(),
  tipRateBp: rateBp(5_000, 'Máximo 50 %'),
  useTables: z.boolean().default(true),
  dayEndHour: z
    .number({ error: 'Debe ser un número' })
    .int()
    .min(0, 'Entre 0 y 12')
    .max(12, 'Entre 0 y 12')
    .default(0)
})

// The logo arrives already resized by the app: a PNG, JPEG or WebP data URL.
export const logoInputSchema = z.object({
  logo: z
    .string()
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, 'La imagen no es válida')
    .max(1_000_000, 'La imagen es muy grande')
    .nullable(),
  logoOnReceipt: z.boolean()
})

export type LogoInput = z.infer<typeof logoInputSchema>

export const printingSettingsSchema = z.object({
  printerName: z.string().min(1).nullable(),
  paperWidthMm: z.union([z.literal(58), z.literal(80)]),
  receiptFooter: z.string().trim().max(120, 'Máximo 120 caracteres'),
  receiptExtraMm: z
    .number({ error: 'Escribe un número de milímetros' })
    .int('Sin decimales')
    .min(0, 'No puede ser negativo')
    .max(150, 'Máximo 150 mm')
    .default(35),
  printMode: z.enum(['escpos', 'driver']).default('escpos')
})

export type BusinessInput = z.input<typeof businessInputSchema>
export type PrintingSettingsInput = z.infer<typeof printingSettingsSchema>

export const backupSettingsSchema = z.object({
  // Null: the default folder inside the app data.
  backupDir: z.string().min(1).nullable(),
  backupKeep: z.number().int().min(1, 'Mínimo 1 copia').max(60, 'Máximo 60 copias'),
  autoBackup: z.boolean()
})

export type BackupSettingsInput = z.infer<typeof backupSettingsSchema>
