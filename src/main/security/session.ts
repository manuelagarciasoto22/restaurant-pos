import type { Permission } from '@shared/permissions'
import type { SessionUser } from '@shared/types'
import { AppError } from '../errors'

// Who is logged in lives here, in the main process. The renderer can ask who it is,
// but cannot set it: the only way in is auth.service login().
let current: SessionUser | null = null

export function getSession(): SessionUser | null {
  return current
}

export function setSession(user: SessionUser | null): void {
  current = user
}

export function requireSession(): SessionUser {
  if (!current) throw new AppError('Tu sesión terminó. Vuelve a iniciar sesión.')
  return current
}

export function requirePermission(permission: Permission): SessionUser {
  const user = requireSession()
  if (!user.permissions.includes(permission)) {
    throw new AppError('No tienes permiso para hacer esto')
  }
  return user
}
