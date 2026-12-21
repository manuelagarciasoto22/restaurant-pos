import { randomUUID } from 'crypto'
import { closeShiftSchema, openShiftSchema } from '@shared/schemas/cash.schema'
import type { CashShift, ShiftSummary } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import {
  findOpenShift,
  findRecentClosedShifts,
  findShiftById,
  insertShift,
  updateShift
} from '../repositories/cash.repository'
import {
  sumPaymentsByMethod,
  sumRefundsForShift,
  sumTipsForShift,
  sumDeliveryFeesForShift
} from '../repositories/payments.repository'
import { findUserWithHashByUsername } from '../repositories/users.repository'
import { verifyPassword } from '../security/password'
import { requireSession } from '../security/session'

export function getOpenShift(db: AppDatabase): CashShift | null {
  return findOpenShift(db) ?? null
}

// RN-01: nothing is sold without an open shift. RN-09a: a shift lasts until
// someone closes it, whatever the clock says: a bar that closes at 2 a.m. keeps
// selling on the same shift after midnight, and after a power cut the same shift
// simply continues.
export function requireShiftForSales(db: AppDatabase): CashShift {
  const shift = findOpenShift(db)
  if (!shift) throw new AppError('La caja está cerrada. Ábrela para poder vender.')
  return shift
}

export function listRecentShifts(db: AppDatabase): CashShift[] {
  return findRecentClosedShifts(db, 20)
}

export async function openShift(db: AppDatabase, input: unknown): Promise<CashShift> {
  const user = requireSession()
  const { openingAmount, password } = openShiftSchema.parse(input)
  await assertPassword(db, user.username, password)

  // RN-02 / RN-09a: an unclosed shift (e.g. after a power cut) must be closed first,
  // with its cash count, instead of being silently replaced or closed automatically.
  if (findOpenShift(db)) throw new AppError('Ya hay una caja abierta. Ciérrala primero.')

  const id = randomUUID()
  insertShift(db, {
    id,
    status: 'OPEN',
    openedBy: user.id,
    openedAt: new Date().toISOString(),
    openingAmount
  })
  return getShiftOrFail(db, id)
}

export function getShiftSummary(db: AppDatabase): ShiftSummary {
  const shift = findOpenShift(db)
  if (!shift) throw new AppError('No hay ninguna caja abierta')
  // Payments of THIS shift, whenever their bill was opened (RN-09). Cash payments
  // already have the change subtracted, so a 100.000 bill for a 28.000 balance
  // adds 28.000 to the drawer (RN-26).
  const byMethod = sumPaymentsByMethod(db, shift.id)
  const cashSales = byMethod.filter((m) => m.isCash).reduce((sum, m) => sum + m.total, 0)
  return {
    shift,
    cashSales,
    expectedCash: shift.openingAmount + cashSales,
    salesByMethod: byMethod
      .filter((m) => !m.isCash)
      .map(({ method, total }) => ({ method, total })),
    tips: sumTipsForShift(db, shift.id),
    refunds: sumRefundsForShift(db, shift.id),
    deliveryFees: sumDeliveryFeesForShift(db, shift.id)
  }
}

export async function closeShift(db: AppDatabase, input: unknown): Promise<CashShift> {
  const user = requireSession()
  const { countedCash, password } = closeShiftSchema.parse(input)
  await assertPassword(db, user.username, password)

  // Open orders are not touched: they stay pending for the next shift (RN-07, RN-08).
  const { shift, expectedCash } = getShiftSummary(db)
  updateShift(db, shift.id, {
    status: 'CLOSED',
    closedBy: user.id,
    closedAt: new Date().toISOString(),
    expectedCash,
    countedCash,
    difference: countedCash - expectedCash // RN-06: negative means cash is missing
  })
  return getShiftOrFail(db, shift.id)
}

async function assertPassword(db: AppDatabase, username: string, password: string): Promise<void> {
  const user = findUserWithHashByUsername(db, username)
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new AppError('Contraseña incorrecta')
  }
}

function getShiftOrFail(db: AppDatabase, id: string): CashShift {
  const shift = findShiftById(db, id)
  if (!shift) throw new Error(`cash shift ${id} not found right after writing it`)
  return shift
}
