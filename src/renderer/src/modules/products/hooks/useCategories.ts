import type { Category } from '@shared/types'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'

const empty: Category[] = []

export function useCategories(): ReturnType<typeof useIpcQuery<Category[]>> {
  return useIpcQuery(window.api.categories.list, empty)
}
