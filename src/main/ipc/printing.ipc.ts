import type { AppDatabase } from '../database/client'
import {
  getPrinters,
  listRecentSales,
  previewReceipt,
  printReceipt,
  printTestPage
} from '../services/printing.service'
import { editPrintingSettings } from '../services/settings.service'
import { handle } from './handle'

export function registerPrintingIpc(db: AppDatabase): void {
  handle('sales:recent', 'order.charge', () => listRecentSales(db))
  handle('printing:receipt', 'order.charge', (orderId) => printReceipt(db, orderId))
  handle('printing:preview', 'order.charge', (orderId) => previewReceipt(db, orderId))
  handle('printing:printers', 'settings.manage', () => getPrinters())
  handle('printing:test', 'settings.manage', () => printTestPage(db))
  handle('settings:update-printing', 'settings.manage', (input) => editPrintingSettings(db, input))
}
