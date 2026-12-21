import type { AppDatabase } from '../database/client'
import { getSalesReport } from '../services/reports.service'
import { handle } from './handle'

export function registerReportsIpc(db: AppDatabase): void {
  handle('reports:sales', 'reports.view', (range) => getSalesReport(db, range))
}
