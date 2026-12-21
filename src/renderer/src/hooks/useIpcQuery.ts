import { useCallback, useEffect, useState } from 'react'
import type { Result } from '@shared/result'

type Status = 'loading' | 'ready' | 'error'

// Loads data from the main process when the component mounts and exposes
// loading/error states plus reload(). The fetcher must be a stable function,
// such as window.api.products.list.
export function useIpcQuery<T>(
  fetcher: () => Promise<Result<T>>,
  initialData: T
): {
  data: T
  status: Status
  error: string | null
  reload: () => Promise<void>
  // For when a mutation already returns the fresh data: no need to ask again.
  setData: (data: T) => void
} {
  const [data, setData] = useState<T>(initialData)
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState<string | null>(null)

  const applyResult = useCallback((result: Result<T>) => {
    if (result.ok) {
      setData(result.data)
      setStatus('ready')
    } else {
      setError(result.error)
      setStatus('error')
    }
  }, [])

  const reload = useCallback(async () => {
    applyResult(await fetcher())
  }, [fetcher, applyResult])

  useEffect(() => {
    // If the page closes before the answer arrives, ignore it instead of
    // updating a component that no longer exists.
    let cancelled = false
    fetcher().then((result) => {
      if (!cancelled) applyResult(result)
    })
    return () => {
      cancelled = true
    }
  }, [fetcher, applyResult])

  return { data, status, error, reload, setData }
}
