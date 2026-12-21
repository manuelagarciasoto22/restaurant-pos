import type { AppDatabase } from '../database/client'
import { listInventory, listMovements, recordMovement } from '../services/inventory.service'
import { handle } from './handle'

export function registerInventoryIpc(db: AppDatabase): void {
  handle('inventory:list', 'inventory.manage', () => listInventory(db))
  handle('inventory:movements', 'inventory.manage', (productId) => listMovements(db, productId))
  handle('inventory:record', 'inventory.manage', (input) => recordMovement(db, input))
}
