import type { AppDatabase } from '../database/client'
import {
  backupNow,
  chooseBackupDir,
  editBackupSettings,
  getBackupOverview,
  openBackupDir,
  restoreBackup
} from '../services/backup.service'
import { handle } from './handle'

export function registerBackupIpc(db: AppDatabase): void {
  handle('backup:overview', 'settings.manage', () => getBackupOverview(db))
  handle('backup:create', 'settings.manage', () => {
    backupNow(db, 'manual')
  })
  handle('backup:choose-dir', 'settings.manage', () => chooseBackupDir())
  handle('backup:open-dir', 'settings.manage', () => openBackupDir(db))
  handle('backup:update-settings', 'settings.manage', (input) => editBackupSettings(db, input))
  handle('backup:restore', 'settings.manage', (input) => restoreBackup(db, input))
}
