// Money is always an integer number of pesos (32000 = $32.000).
// These functions are the only place where it becomes text and back.

const formatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0
})

const amountFormatter = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 })

export function formatMoney(pesos: number): string {
  return formatter.format(pesos)
}

// Without the currency sign, for inputs: 32000 → "32.000".
export function formatAmount(pesos: number): string {
  return amountFormatter.format(pesos)
}

// Accepts what a cashier would type: "32000", "32.000", "$ 32.000".
// Returns null for anything else, including cents ("32.500,50"): Colombian pesos
// are charged without cents, so a decimal part is almost always a typo.
export function parseMoney(text: string): number | null {
  const cleaned = text.replace(/[$\s]/g, '')
  if (!/^\d{1,3}(\.\d{3})*$|^\d+$/.test(cleaned)) return null
  return Number(cleaned.replace(/\./g, ''))
}
