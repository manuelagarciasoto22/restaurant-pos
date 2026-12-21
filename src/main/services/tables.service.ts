import { randomUUID } from 'crypto'
import { z } from 'zod'
import { tableInputSchema } from '@shared/schemas/table.schema'
import type { DiningTable } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import { countAllOrdersForTable, countOpenOrdersForTable } from '../repositories/orders.repository'
import {
  deleteTable,
  existsTableWithName,
  findAllTables,
  findTableById,
  getNextTableSortOrder,
  insertTable,
  updateTable
} from '../repositories/tables.repository'

const idSchema = z.string().min(1)

export function listTables(db: AppDatabase): DiningTable[] {
  return findAllTables(db)
}

export function createTable(db: AppDatabase, input: unknown): DiningTable {
  const data = tableInputSchema.parse(input)
  assertNameAvailable(db, data.name)

  const now = new Date().toISOString()
  const table: DiningTable = {
    id: randomUUID(),
    ...data,
    sortOrder: getNextTableSortOrder(db),
    isActive: true,
    createdAt: now,
    updatedAt: now
  }
  insertTable(db, table)
  return table
}

export function editTable(db: AppDatabase, id: unknown, input: unknown): DiningTable {
  const current = getExistingTable(db, idSchema.parse(id))
  const data = tableInputSchema.parse(input)
  assertNameAvailable(db, data.name, current.id)

  const updatedAt = new Date().toISOString()
  updateTable(db, current.id, { ...data, updatedAt })
  return { ...current, ...data, updatedAt }
}

// Tables are never deleted: past orders still point to them.
export function setTableActive(db: AppDatabase, id: unknown, isActive: unknown): DiningTable {
  const current = getExistingTable(db, idSchema.parse(id))
  const active = z.boolean().parse(isActive)

  // A hidden table with open bills would leave them unreachable from the tables screen.
  if (!active && countOpenOrdersForTable(db, current.id) > 0) {
    throw new AppError(`"${current.name}" tiene cuentas abiertas. Cóbralas o cancélalas primero.`)
  }

  const updatedAt = new Date().toISOString()
  updateTable(db, current.id, { isActive: active, updatedAt })
  return { ...current, isActive: active, updatedAt }
}

// "Quitar mesa" from the tables screen. A table that was never used (e.g. created
// by mistake) is deleted. One with sales is only hidden, because its old bills and
// receipts still point to it; it can be reactivated in Configuración → Mesas.
export function removeTable(
  db: AppDatabase,
  id: unknown
): { table: DiningTable; result: 'deleted' | 'deactivated' } {
  const table = getExistingTable(db, idSchema.parse(id))
  if (countOpenOrdersForTable(db, table.id) > 0) {
    throw new AppError(`"${table.name}" tiene cuentas abiertas. Cóbralas o cancélalas primero.`)
  }

  if (countAllOrdersForTable(db, table.id) === 0) {
    deleteTable(db, table.id)
    return { table, result: 'deleted' }
  }
  return { table: setTableActive(db, table.id, false), result: 'deactivated' }
}

function getExistingTable(db: AppDatabase, id: string): DiningTable {
  const table = findTableById(db, id)
  if (!table) throw new AppError('La mesa no existe')
  return table
}

function assertNameAvailable(db: AppDatabase, name: string, exceptId?: string): void {
  if (existsTableWithName(db, name, exceptId)) {
    throw new AppError(`Ya existe una mesa llamada "${name}"`)
  }
}
