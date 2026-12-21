import { desc, eq, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import type { CashShift } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { cashShifts, users } from '../database/schema'

type ShiftRow = typeof cashShifts.$inferInsert

// users is joined twice: once for who opened and once for who closed.
const openedByUser = alias(users, 'opened_by_user')
const closedByUser = alias(users, 'closed_by_user')

// One query for every read, so all of them return the same CashShift shape.
function findShifts(db: AppDatabase, where: SQL, limit = 1000): CashShift[] {
  return db
    .select({
      id: cashShifts.id,
      status: cashShifts.status,
      openedById: cashShifts.openedBy,
      openedByName: openedByUser.name,
      openedAt: cashShifts.openedAt,
      openingAmount: cashShifts.openingAmount,
      closedById: cashShifts.closedBy,
      closedByName: closedByUser.name,
      closedAt: cashShifts.closedAt,
      expectedCash: cashShifts.expectedCash,
      countedCash: cashShifts.countedCash,
      difference: cashShifts.difference
    })
    .from(cashShifts)
    .innerJoin(openedByUser, eq(cashShifts.openedBy, openedByUser.id))
    .leftJoin(closedByUser, eq(cashShifts.closedBy, closedByUser.id))
    .where(where)
    .orderBy(desc(cashShifts.openedAt))
    .limit(limit)
    .all()
}

export function findOpenShift(db: AppDatabase): CashShift | undefined {
  return findShifts(db, eq(cashShifts.status, 'OPEN'))[0]
}

export function findShiftById(db: AppDatabase, id: string): CashShift | undefined {
  return findShifts(db, eq(cashShifts.id, id))[0]
}

export function findRecentClosedShifts(db: AppDatabase, limit: number): CashShift[] {
  return findShifts(db, eq(cashShifts.status, 'CLOSED'), limit)
}

export function insertShift(db: AppDatabase, shift: ShiftRow): void {
  db.insert(cashShifts).values(shift).run()
}

export function updateShift(db: AppDatabase, id: string, changes: Partial<ShiftRow>): void {
  db.update(cashShifts).set(changes).where(eq(cashShifts.id, id)).run()
}
