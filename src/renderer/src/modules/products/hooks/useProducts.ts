import type { ProductListItem } from '@shared/types'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'

const empty: ProductListItem[] = []

export function useProducts(): ReturnType<typeof useIpcQuery<ProductListItem[]>> {
  return useIpcQuery(window.api.products.list, empty)
}
