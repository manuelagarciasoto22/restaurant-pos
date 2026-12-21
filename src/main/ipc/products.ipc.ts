import type { AppDatabase } from '../database/client'
import {
  createProduct,
  editProduct,
  listProducts,
  setProductActive
} from '../services/products.service'
import { handle } from './handle'

export function registerProductsIpc(db: AppDatabase): void {
  handle('products:list', 'session', () => listProducts(db))
  handle('products:create', 'products.manage', (input) => createProduct(db, input))
  handle('products:update', 'products.manage', (id, input) => editProduct(db, id, input))
  handle('products:set-active', 'products.manage', (id, isActive) =>
    setProductActive(db, id, isActive)
  )
}
