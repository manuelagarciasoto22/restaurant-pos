import { randomUUID } from 'crypto'
import { z } from 'zod'
import { categoryInputSchema } from '@shared/schemas/category.schema'
import type { Category } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import {
  findAllCategories,
  findCategoryById,
  findCategoryByName,
  getNextCategorySortOrder,
  insertCategory,
  updateCategory
} from '../repositories/categories.repository'

const idSchema = z.string().min(1)

export function listCategories(db: AppDatabase): Category[] {
  return findAllCategories(db)
}

export function createCategory(db: AppDatabase, input: unknown): Category {
  const { name } = categoryInputSchema.parse(input)
  assertNameAvailable(db, name)

  const now = new Date().toISOString()
  const category: Category = {
    id: randomUUID(),
    name,
    sortOrder: getNextCategorySortOrder(db),
    isActive: true,
    createdAt: now,
    updatedAt: now
  }
  insertCategory(db, category)
  return category
}

export function renameCategory(db: AppDatabase, id: unknown, input: unknown): Category {
  const current = getExistingCategory(db, idSchema.parse(id))
  const { name } = categoryInputSchema.parse(input)
  assertNameAvailable(db, name, current.id)

  const updatedAt = new Date().toISOString()
  updateCategory(db, current.id, { name, updatedAt })
  return { ...current, name, updatedAt }
}

// Categories are never deleted: old orders and products still point to them.
export function setCategoryActive(db: AppDatabase, id: unknown, isActive: unknown): Category {
  const current = getExistingCategory(db, idSchema.parse(id))
  const active = z.boolean().parse(isActive)

  const updatedAt = new Date().toISOString()
  updateCategory(db, current.id, { isActive: active, updatedAt })
  return { ...current, isActive: active, updatedAt }
}

function getExistingCategory(db: AppDatabase, id: string): Category {
  const category = findCategoryById(db, id)
  if (!category) throw new AppError('La categoría no existe')
  return category
}

function assertNameAvailable(db: AppDatabase, name: string, exceptId?: string): void {
  const existing = findCategoryByName(db, name)
  if (existing && existing.id !== exceptId) {
    throw new AppError(`Ya existe una categoría llamada "${existing.name}"`)
  }
}
