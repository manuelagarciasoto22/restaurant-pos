import type { AppDatabase } from '../database/client'
import { editBusiness, getBusiness, setLogo } from '../services/settings.service'
import { handle } from './handle'

export function registerSettingsIpc(db: AppDatabase): void {
  handle('settings:get-business', 'public', () => getBusiness(db))
  handle('settings:update-business', 'settings.manage', (input) => editBusiness(db, input))
  handle('settings:set-logo', 'settings.manage', (input) => setLogo(db, input))
}
