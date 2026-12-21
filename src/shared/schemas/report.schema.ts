import { z } from 'zod'

const MAX_DAYS = 366

// The renderer turns "hoy", "este mes"... into two instants in the computer's
// local time; the period includes `from` and excludes `to`.
export const reportRangeSchema = z
  .object({
    from: z.iso.datetime(),
    to: z.iso.datetime()
  })
  .refine((range) => range.from < range.to, {
    message: 'La fecha inicial debe ser anterior a la final'
  })
  .refine(
    (range) =>
      new Date(range.to).getTime() - new Date(range.from).getTime() <= MAX_DAYS * 86_400_000,
    { message: 'El período máximo es de un año' }
  )

export type ReportRange = z.infer<typeof reportRangeSchema>
