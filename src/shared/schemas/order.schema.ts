import { z } from 'zod'

function blankToNull(value: string | null): string | null {
  return value || null
}

// Optional name to tell bills apart: a customer ("Juan") or "Cuenta 2".
export const orderLabelSchema = z
  .string()
  .trim()
  .max(30, 'Máximo 30 caracteres')
  .nullable()
  .transform(blankToNull)

export const createOrderSchema = z
  .object({
    type: z.enum(['DINE_IN', 'COUNTER', 'TAKEAWAY', 'DELIVERY']),
    tableId: z.string().min(1).nullable(),
    label: orderLabelSchema
  })
  // RN-10: only table orders have a table.
  .refine((data) => (data.type === 'DINE_IN') === (data.tableId !== null), {
    message: 'Una cuenta de mesa necesita una mesa, y una de mostrador o para llevar no',
    path: ['tableId']
  })

export const addItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(99).default(1)
})

// The types a bill without a table can switch between.
export const orderTypeChangeSchema = z.enum(['COUNTER', 'TAKEAWAY', 'DELIVERY'])

// Varies with the distance, so it is typed for each delivery order (0 = free).
export const deliveryFeeSchema = z
  .number({ error: 'Escribe el valor' })
  .int('Debe ser un número entero')
  .min(0, 'No puede ser negativo')
  .max(1_000_000, 'Valor demasiado alto')

export const itemQuantitySchema = z
  .number()
  .int('Debe ser un número entero')
  .min(0, 'No puede ser negativo')
  .max(99, 'Máximo 99 unidades')

export const itemNotesSchema = z
  .string()
  .trim()
  .max(100, 'Máximo 100 caracteres')
  .nullable()
  .transform(blankToNull)

// Whole-bill discount (anyone may apply it; it is always recorded in the audit log).
// PERCENT: value in basis points (1000 = 10 %). AMOUNT: value in pesos.
export const discountInputSchema = z
  .object({
    type: z.enum(['PERCENT', 'AMOUNT']),
    value: z
      .number({ error: 'Debe ser un número' })
      .int('Debe ser un número entero')
      .positive('El descuento debe ser mayor que cero'),
    reason: z.string().trim().max(80, 'Máximo 80 caracteres').nullable().transform(blankToNull)
  })
  .refine((data) => data.type !== 'PERCENT' || data.value <= 10_000, {
    message: 'Máximo 100 %',
    path: ['value']
  })

export type DiscountInput = z.input<typeof discountInputSchema>

// Fase C: move a whole bill to another table.
export const moveOrderSchema = z.object({ tableId: z.string().min(1) })

// Fase C: pass some products (or part of a line) to another bill: an existing open
// bill (to join them) or a new one on the same table (to split the bill).
export const moveItemsSchema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string().min(1),
        quantity: z.number().int().min(1).max(99)
      })
    )
    .min(1, 'Escoge al menos un producto'),
  target: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('existing'), orderId: z.string().min(1) }),
    z.object({ kind: z.literal('new'), label: orderLabelSchema })
  ])
})

export type MoveItemsInput = z.input<typeof moveItemsSchema>
export type CreateOrderInput = z.input<typeof createOrderSchema>
export type AddItemInput = z.input<typeof addItemSchema>
