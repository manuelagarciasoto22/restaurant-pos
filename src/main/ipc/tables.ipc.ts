import type { AppDatabase } from '../database/client'
import {
  createTable,
  editTable,
  listTables,
  removeTable,
  setTableActive
} from '../services/tables.service'
import { handle } from './handle'

export function registerTablesIpc(db: AppDatabase): void {
  handle('tables:list', 'session', () => listTables(db))
  handle('tables:create', 'tables.manage', (input) => createTable(db, input))
  handle('tables:update', 'tables.manage', (id, input) => editTable(db, id, input))
  handle('tables:set-active', 'tables.manage', (id, isActive) => setTableActive(db, id, isActive))
  handle('tables:remove', 'tables.manage', (id) => removeTable(db, id))
}
