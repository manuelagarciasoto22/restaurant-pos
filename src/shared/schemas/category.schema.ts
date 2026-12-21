import { z } from 'zod'

// Used twice: by the form in React (instant feedback) and by the service in the
// main process (the real check, because anything can call window.api).
export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(50, 'Máximo 50 caracteres')
})

export type CategoryInput = z.infer<typeof categoryInputSchema>
