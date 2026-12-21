import { reportRangeSchema } from '@shared/schemas/report.schema'
import type { SalesReport } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { getBusiness } from './settings.service'
import {
  queryByCategory,
  queryByPaymentMethod,
  queryByWaiter,
  querySalesByDay,
  querySalesByHour,
  querySummary,
  queryTopProducts
} from '../repositories/reports.repository'

const TOP_PRODUCTS = 15

export function getSalesReport(db: AppDatabase, input: unknown): SalesReport {
  const range = reportRangeSchema.parse(input)
  const { dayEndHour } = getBusiness(db)
  // One transaction so every number comes from the same moment, even if a sale
  // is being charged on another screen while the report runs.
  return db.transaction(() => ({
    summary: querySummary(db, range),
    byDay: querySalesByDay(db, range, dayEndHour),
    byHour: querySalesByHour(db, range),
    byPaymentMethod: queryByPaymentMethod(db, range),
    topProducts: queryTopProducts(db, range, TOP_PRODUCTS),
    byCategory: queryByCategory(db, range),
    byWaiter: queryByWaiter(db, range)
  }))
}
