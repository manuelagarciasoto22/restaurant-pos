import { z } from 'zod'
import { parseMoney } from '@shared/money'

const MONEY_HINT = 'Escribe el valor en pesos, sin centavos. Ej: 32.000'

// Form field where the cashier types money ("32.000"); the form receives 32000.
export const moneyText = z.string().transform((text, ctx) => {
  const value = parseMoney(text)
  if (value === null) {
    ctx.addIssue({ code: 'custom', message: text.trim() ? MONEY_HINT : 'Escribe un valor' })
    return z.NEVER
  }
  return value
})

// Same, but blank means "not set" (null).
export const optionalMoneyText = z.string().transform((text, ctx) => {
  if (!text.trim()) return null
  const value = parseMoney(text)
  if (value === null) {
    ctx.addIssue({ code: 'custom', message: MONEY_HINT })
    return z.NEVER
  }
  return value
})

// Percentage typed as "19" or "8,5"; the form receives basis points (1900, 850).
export const percentText = z.string().transform((text, ctx) => {
  const cleaned = text.trim().replace('%', '').trim().replace(',', '.')
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(cleaned)) {
    ctx.addIssue({ code: 'custom', message: 'Escribe un porcentaje, por ejemplo 19 o 8,5' })
    return z.NEVER
  }
  return Math.round(Number(cleaned) * 100)
})

// 1900 → "19", 850 → "8,5"
export function formatPercent(rateBp: number): string {
  return String(rateBp / 100).replace('.', ',')
}
