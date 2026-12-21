import type { AppDatabase } from '../database/client'
import {
  createModifier,
  editModifier,
  listModifiers,
  setModifierActive
} from '../services/modifiers.service'
import { handle } from './handle'

export function registerModifiersIpc(db: AppDatabase): void {
  // Everyone selling needs the list to offer the options on the order screen.
  handle('modifiers:list', 'session', () => listModifiers(db))
  handle('modifiers:create', 'products.manage', (input) => createModifier(db, input))
  handle('modifiers:update', 'products.manage', (id, input) => editModifier(db, id, input))
  handle('modifiers:set-active', 'products.manage', (id, isActive) =>
    setModifierActive(db, id, isActive)
  )
}
