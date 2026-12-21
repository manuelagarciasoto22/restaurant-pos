import { z } from 'zod'

export const chargeOrderSchema = z.object({
  // RN-21: the customer decides whether to add the suggested tip.
  includeTip: z.boolean(),
  tenders: z
    .array(
      z.object({
        methodId: z.string().min(1),
        // Cash: what the customer handed over. Others: the exact amount.
        amount: z
          .number({ error: 'Debe ser un número' })
          .int('Sin centavos: el valor debe ser en pesos enteros')
          .positive('Cada pago debe ser mayor que cero')
          .max(100_000_000, 'El valor es demasiado alto')
      })
    )
    // Empty only for a bill that comes to $0 (100 % discount); settlePayments
    // rejects an empty list for anything else.
    .max(10, 'Máximo 10 pagos')
})

export type ChargeOrderInput = z.infer<typeof chargeOrderSchema>
