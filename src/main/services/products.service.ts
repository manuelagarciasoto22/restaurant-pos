import { randomUUID } from 'crypto'
import { z } from 'zod'
import { productInputSchema, type ProductInput } from '@shared/schemas/product.schema'
import type { Product, ProductListItem } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import { recordAudit } from './audit.service'
import { findCategoryById } from '../repositories/categories.repository'
import {
  existsProductWithName,
  existsProductWithSku,
  findAllProducts,
  findProductById,
  insertProduct,
  updateProduct
} from '../repositories/products.repository'

const idSchema = z.string().min(1)

export function listProducts(db: AppDatabase): ProductListItem[] {
  return findAllProducts(db)
}

export function createProduct(db: AppDatabase, input: unknown): Product {
  const data = productInputSchema.parse(input)
  assertValid(db, data)

  const now = new Date().toISOString()
  const product: Product = {
    id: randomUUID(),
    ...data,
    // Stock only changes through inventory movements (inventory.service).
    stock: 0,
    isActive: true,
    createdAt: now,
    updatedAt: now
  }
  insertProduct(db, product)
  return product
}

// Changing the price here never touches past sales: each order line keeps a copy
// of the price it was sold at (RN-17).
export function editProduct(db: AppDatabase, id: unknown, input: unknown): Product {
  const current = getExistingProduct(db, idSchema.parse(id))
  const data = productInputSchema.parse(input)
  assertValid(db, data, current)

  const updatedAt = new Date().toISOString()
  db.transaction(() => {
    updateProduct(db, current.id, { ...data, updatedAt })
    if (data.price !== current.price) {
      recordAudit(db, {
        action: 'PRODUCT_PRICE_CHANGED',
        entity: 'product',
        entityId: current.id,
        before: { price: current.price },
        after: { price: data.price }
      })
    }
  })
  return { ...current, ...data, updatedAt }
}

// Products are never deleted: past orders still point to them.
export function setProductActive(db: AppDatabase, id: unknown, isActive: unknown): Product {
  const current = getExistingProduct(db, idSchema.parse(id))
  const active = z.boolean().parse(isActive)

  const updatedAt = new Date().toISOString()
  updateProduct(db, current.id, { isActive: active, updatedAt })
  return { ...current, isActive: active, updatedAt }
}

function getExistingProduct(db: AppDatabase, id: string): Product {
  const product = findProductById(db, id)
  if (!product) throw new AppError('El producto no existe')
  return product
}

// Rules that need the database, so Zod alone cannot check them.
function assertValid(db: AppDatabase, data: ProductInput, current?: Product): void {
  const category = findCategoryById(db, data.categoryId)
  if (!category) throw new AppError('La categoría no existe')
  // A product may stay in a category that was deactivated later,
  // but it cannot be moved into an inactive one.
  if (!category.isActive && category.id !== current?.categoryId) {
    throw new AppError(`La categoría "${category.name}" está inactiva`)
  }

  if (existsProductWithName(db, data.name, current?.id)) {
    throw new AppError(`Ya existe un producto llamado "${data.name}"`)
  }
  if (data.sku && existsProductWithSku(db, data.sku, current?.id)) {
    throw new AppError(`El código "${data.sku}" ya lo usa otro producto`)
  }
}
