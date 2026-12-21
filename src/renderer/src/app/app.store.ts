import { create } from 'zustand'
import type { Permission } from '@shared/permissions'
import type { Business, SessionUser } from '@shared/types'
import { unwrap } from '@renderer/lib/ipc'

type Status = 'idle' | 'loading' | 'ready' | 'error'

type AppState = {
  business: Business | null
  version: string | null
  // True on a fresh installation, until the administrator is created.
  needsSetup: boolean
  session: SessionUser | null
  status: Status
  error: string | null
  load: () => Promise<void>
  setBusiness: (business: Business) => void
  setSession: (session: SessionUser) => void
  logout: () => Promise<void>
}

// Data the whole app needs is loaded once at startup and read from here,
// instead of every component asking the main process again.
export const useAppStore = create<AppState>((set) => ({
  business: null,
  version: null,
  needsSetup: false,
  session: null,
  status: 'idle',
  error: null,
  load: async () => {
    set({ status: 'loading', error: null })
    try {
      const [business, version, needsSetup, session] = await Promise.all([
        unwrap(window.api.settings.getBusiness()),
        unwrap(window.api.app.getVersion()),
        unwrap(window.api.auth.needsSetup()),
        // The session lives in the main process, so it survives a page reload.
        unwrap(window.api.auth.currentUser())
      ])
      set({ business, version, needsSetup, session, status: 'ready' })
    } catch (err) {
      set({ status: 'error', error: err instanceof Error ? err.message : String(err) })
    }
  },
  // After saving in Configuración, so the sidebar shows the new name right away.
  setBusiness: (business) => set({ business }),
  setSession: (session) => set({ session, needsSetup: false }),
  logout: async () => {
    await window.api.auth.logout()
    set({ session: null })
  }
}))

// For showing or hiding UI only. The main process checks permissions again on every call.
export function useCan(permission: Permission): boolean {
  return useAppStore((state) => state.session?.permissions.includes(permission) ?? false)
}
