import type { AppDatabase } from '../database/client'
import {
  createRecoveryCode,
  currentUser,
  hasRecoveryCode,
  login,
  logout,
  needsSetup,
  recoverPassword,
  setupAdmin
} from '../services/auth.service'
import { handle } from './handle'

export function registerAuthIpc(db: AppDatabase): void {
  handle('auth:needs-setup', 'public', () => needsSetup(db))
  handle('auth:setup-admin', 'public', (input) => setupAdmin(db, input))
  handle('auth:login', 'public', (input) => login(db, input))
  handle('auth:logout', 'public', () => logout())
  handle('auth:current-user', 'public', () => currentUser())
  handle('auth:recover-password', 'public', (input) => recoverPassword(db, input))
  handle('auth:has-recovery-code', 'session', () => hasRecoveryCode(db))
  handle('auth:new-recovery-code', 'session', (input) => createRecoveryCode(db, input))
}
