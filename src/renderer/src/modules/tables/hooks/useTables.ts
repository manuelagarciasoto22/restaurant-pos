import type { DiningTable } from '@shared/types'
import { useIpcQuery } from '@renderer/hooks/useIpcQuery'

const empty: DiningTable[] = []

export function useTables(): ReturnType<typeof useIpcQuery<DiningTable[]>> {
  return useIpcQuery(window.api.tables.list, empty)
}
