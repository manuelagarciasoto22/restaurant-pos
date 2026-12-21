import { ipcMain } from 'electron'
import { ZodError } from 'zod'
import type { Permission } from '@shared/permissions'
import type { Result } from '@shared/result'
import { AppError } from '../errors'
import { requirePermission, requireSession } from '../security/session'

// public: anyone, even before logging in (login screen, business name).
// session: any logged-in user.
// a Permission: only users whose role has it.
export type Access = 'public' | 'session' | Permission

// Registers an IPC channel and turns its outcome into a Result.
// Arguments arrive as unknown on purpose: they come from the renderer and must be
// validated by the service before being trusted.
export function handle<T>(
  channel: string,
  access: Access,
  fn: (...args: unknown[]) => T | Promise<T>
): void {
  ipcMain.handle(channel, async (_event, ...args: unknown[]): Promise<Result<T>> => {
    try {
      // Checked here, in the main process, for every call: hiding a button in React
      // is only convenience, this is the actual protection.
      if (access === 'session') requireSession()
      else if (access !== 'public') requirePermission(access)

      return { ok: true, data: await fn(...args) }
    } catch (error) {
      if (error instanceof AppError) return { ok: false, error: error.message }
      if (error instanceof ZodError) {
        return { ok: false, error: error.issues[0]?.message ?? 'Datos inválidos' }
      }
      console.error(`[ipc] ${channel} failed:`, error)
      return { ok: false, error: 'Ocurrió un error inesperado' }
    }
  })
}
