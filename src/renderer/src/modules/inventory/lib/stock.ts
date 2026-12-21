import type { Product } from '@shared/types'

export type StockLevel = 'out' | 'low' | 'ok'

// Out: nothing left (or negative, RN-29). Low: at or below the minimum set.
export function stockLevel(product: Pick<Product, 'stock' | 'minStock'>): StockLevel {
  if (product.stock <= 0) return 'out'
  if (product.minStock !== null && product.stock <= product.minStock) return 'low'
  return 'ok'
}

export const stockLevelStyles: Record<StockLevel, string> = {
  out: 'bg-red-100 text-red-800',
  low: 'bg-accent-soft text-brand-dark',
  ok: 'bg-success-soft text-success'
}

export const stockLevelLabels: Record<StockLevel, string> = {
  out: 'Agotado',
  low: 'Bajo',
  ok: 'OK'
}
