import type { AppDatabase } from '../database/client'
import {
  closeShift,
  getOpenShift,
  getShiftSummary,
  listRecentShifts,
  openShift
} from '../services/cash.service'
import { handle } from './handle'

export function registerCashIpc(db: AppDatabase): void {
  // Anyone logged in can see whether the drawer is open (waiters need it to sell).
  handle('cash:current', 'session', () => getOpenShift(db))
  handle('cash:history', 'cash.open', () => listRecentShifts(db))
  handle('cash:open', 'cash.open', (input) => openShift(db, input))
  handle('cash:summary', 'cash.close', () => getShiftSummary(db))
  handle('cash:close', 'cash.close', (input) => closeShift(db, input))
}
