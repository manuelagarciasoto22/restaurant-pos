import { randomUUID } from 'crypto'
import { z } from 'zod'
import { modifierInputSchema } from '@shared/schemas/modifier.schema'
import type { Modifier } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import { findCategoryById } from '../repositories/categories.repository'
import {
  existsModifierWithName,
  findAllModifiers,
  findModifierById,
  getNextModifierSortOrder,
  insertModifier,
  setModifierCategories,
  updateModifier
} from '../repositories/modifiers.repository'

const idSchema = z.string().min(1)

export function listModifiers(db: AppDatabase): Modifier[] {
  return findAllModifiers(db)
}

export function createModifier(db: AppDatabase, input: unknown): Modifier {
  const data = modifierInputSchema.parse(input)
  assertValid(db, data.name, data.categoryIds)

  const now = new Date().toISOString()
  const id = randomUUID()
  db.transaction(() => {
    insertModifier(db, {
      id,
      name: data.name,
      price: data.price,
      sortOrder: getNextModifierSortOrder(db),
      isActive: true,
      createdAt: now,
      updatedAt: now
    })
    setModifierCategories(db, id, data.categoryIds)
  })
  return getExisting(db, id)
}

// Changing an option's price only affects lines from now on: chosen options are
// copied onto each order line (RN-17).
export function editModifier(db: AppDatabase, id: unknown, input: unknown): Modifier {
  const current = getExisting(db, idSchema.parse(id))
  const data = modifierInputSchema.parse(input)
  assertValid(db, data.name, data.categoryIds, current.id)

  db.transaction(() => {
    updateModifier(db, current.id, {
      name: data.name,
      price: data.price,
      updatedAt: new Date().toISOString()
    })
    setModifierCategories(db, current.id, data.categoryIds)
  })
  return getExisting(db, current.id)
}

// Options are never deleted: past order lines point to them.
export function setModifierActive(db: AppDatabase, id: unknown, isActive: unknown): Modifier {
  const current = getExisting(db, idSchema.parse(id))
  updateModifier(db, current.id, {
    isActive: z.boolean().parse(isActive),
    updatedAt: new Date().toISOString()
  })
  return getExisting(db, current.id)
}

function getExisting(db: AppDatabase, id: string): Modifier {
  const modifier = findModifierById(db, id)
  if (!modifier) throw new AppError('La opción no existe')
  return modifier
}

function assertValid(
  db: AppDatabase,
  name: string,
  categoryIds: string[],
  exceptId?: string
): void {
  if (existsModifierWithName(db, name, exceptId)) {
    throw new AppError(`Ya existe una opción llamada "${name}"`)
  }
  for (const categoryId of categoryIds) {
    if (!findCategoryById(db, categoryId)) throw new AppError('Una de las categorías no existe')
  }
}
