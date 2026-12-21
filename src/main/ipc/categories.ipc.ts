import type { AppDatabase } from '../database/client'
import {
  createCategory,
  listCategories,
  renameCategory,
  setCategoryActive
} from '../services/categories.service'
import { handle } from './handle'

export function registerCategoriesIpc(db: AppDatabase): void {
  handle('categories:list', 'session', () => listCategories(db))
  handle('categories:create', 'products.manage', (input) => createCategory(db, input))
  handle('categories:rename', 'products.manage', (id, input) => renameCategory(db, id, input))
  handle('categories:set-active', 'products.manage', (id, isActive) =>
    setCategoryActive(db, id, isActive)
  )
}
