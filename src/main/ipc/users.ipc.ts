import type { AppDatabase } from '../database/client'
import {
  createUser,
  editUser,
  listRoles,
  listUsers,
  setUserActive
} from '../services/users.service'
import { handle } from './handle'

export function registerUsersIpc(db: AppDatabase): void {
  handle('users:list', 'users.manage', () => listUsers(db))
  handle('users:roles', 'users.manage', () => listRoles(db))
  handle('users:create', 'users.manage', (input) => createUser(db, input))
  handle('users:update', 'users.manage', (id, input) => editUser(db, id, input))
  handle('users:set-active', 'users.manage', (id, isActive) => setUserActive(db, id, isActive))
}
