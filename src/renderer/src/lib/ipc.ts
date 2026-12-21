import type { Result } from '@shared/result'

// Turns a failed Result back into a thrown Error, for code that prefers try/catch.
export async function unwrap<T>(promise: Promise<Result<T>>): Promise<T> {
  const result = await promise
  if (!result.ok) throw new Error(result.error)
  return result.data
}
