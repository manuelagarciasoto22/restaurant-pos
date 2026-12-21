import { z } from 'zod'
import { orderTitle } from '@shared/labels'
import type { Business, PaidOrderSummary, Receipt, ReceiptHeader } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { AppError } from '../errors'
import {
  findActiveItems,
  findOrderById,
  findReceiptHeaderJson,
  findRecentPaidOrders,
  updateOrder
} from '../repositories/orders.repository'
import { findPaymentsByOrder } from '../repositories/payments.repository'
import { listPrinters, printHtml } from '../printing/printer'
import { buildEscPosReceipt } from '../printing/escpos'
import { logoForPrinter } from '../printing/logo-raster'
import { printRaw } from '../printing/raw-printer'
import { renderReceiptHtml } from '../printing/receipt-html'
import { getBusiness } from './settings.service'

const idSchema = z.string().min(1)

export function listRecentSales(db: AppDatabase): PaidOrderSummary[] {
  return findRecentPaidOrders(db, 100)
}

export function getPrinters(): Promise<string[]> {
  return listPrinters()
}

// Builds the receipt only from what was saved when the bill was charged, never
// from current products or settings, so a reprint is identical to the original (RN-33).
export function buildReceipt(db: AppDatabase, orderId: string): Receipt {
  const order = findOrderById(db, orderId)
  if (!order) throw new AppError('La cuenta no existe')
  const charged = order.status === 'PAID' || order.status === 'VOIDED'
  if (!charged || order.receiptNumber === null || order.paidAt === null) {
    throw new AppError('Solo se imprimen facturas de cuentas cobradas')
  }

  const savedHeader = findReceiptHeaderJson(db, order.id)
  const header: ReceiptHeader = savedHeader
    ? (JSON.parse(savedHeader) as ReceiptHeader)
    : currentHeader(db) // bills charged before receipts existed have no saved header

  return {
    header,
    logo: receiptLogo(db),
    receiptNumber: order.receiptNumber,
    paidAt: order.paidAt,
    title: orderTitle(order),
    cashierName: order.paidByName ?? '',
    items: findActiveItems(db, order.id).map((item) => ({
      name: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      notes: item.notes,
      modifiers: item.modifiers.map(({ name, price }) => ({ name, price }))
    })),
    subtotal: order.subtotal,
    discountAmount: order.discountAmount,
    taxRateBp: order.taxRateBp,
    taxAmount: order.taxAmount,
    tipAmount: order.tipAmount,
    deliveryFee: order.deliveryFee,
    total: order.total,
    payments: findPaymentsByOrder(db, order.id).map((payment) => ({
      method: payment.methodName,
      amount: payment.amount,
      received: payment.receivedAmount,
      change: payment.changeAmount
    })),
    // The first print is the original; any later one says COPIA.
    isCopy: order.printCount > 0,
    isVoided: order.status === 'VOIDED'
  }
}

// The receipt as it would print, to check a sale on screen (Ventas → Ver factura).
// It is never marked COPIA because nothing is printed.
export function previewReceipt(db: AppDatabase, orderId: unknown): string {
  const receipt = buildReceipt(db, idSchema.parse(orderId))
  return renderReceiptHtml({ ...receipt, isCopy: false }, getBusiness(db).paperWidthMm)
}

// RN-30/31/33: printing is optional and can be repeated. A failed print never
// touches the sale, which was already saved when it was charged.
export async function printReceipt(db: AppDatabase, orderId: unknown): Promise<void> {
  const id = idSchema.parse(orderId)
  const business = getBusiness(db)
  if (!business.printerName) {
    throw new AppError('No hay impresora configurada. Elígela en Configuración → Impresión.')
  }

  await sendToPrinter(business, business.printerName, buildReceipt(db, id))

  const order = findOrderById(db, id)
  updateOrder(db, id, { printCount: (order?.printCount ?? 0) + 1 })
}

export async function printTestPage(db: AppDatabase): Promise<void> {
  const business = getBusiness(db)
  if (!business.printerName) throw new AppError('Primero elige una impresora y guarda')

  const sample: Receipt = {
    header: currentHeader(db),
    logo: receiptLogo(db),
    receiptNumber: 0,
    paidAt: new Date().toISOString(),
    // Long enough to check that nothing is cut: on the right (the big amounts,
    // the long name) and at the end (the totals and the footer must come out).
    title: 'Prueba de impresión · Mesa de la terraza',
    cashierName: 'Administrador',
    items: [
      {
        name: 'Promo hamburguesa',
        quantity: 2,
        unitPrice: 42_000,
        lineTotal: 84_000,
        notes: null,
        modifiers: [{ name: 'Queso extra', price: 3_000 }]
      },
      {
        name: 'Margarita',
        quantity: 2,
        unitPrice: 20_000,
        lineTotal: 40_000,
        notes: 'Sin sal',
        modifiers: []
      },
      {
        name: 'Cerveza',
        quantity: 6,
        unitPrice: 6_000,
        lineTotal: 36_000,
        notes: null,
        modifiers: []
      }
    ],
    subtotal: 160_000,
    discountAmount: 0,
    taxRateBp: 0,
    taxAmount: 0,
    tipAmount: 16_000,
    deliveryFee: 0,
    total: 176_000,
    payments: [
      { method: 'Nequi', amount: 76_000, received: null, change: 0 },
      { method: 'Efectivo', amount: 100_000, received: 100_000, change: 0 }
    ],
    isCopy: false,
    isVoided: false
  }
  await sendToPrinter(business, business.printerName, sample, '— FIN DE LA PRUEBA —')
}

// Thermal printers get ESC/POS commands directly (the printer feeds to its own
// cutter and cuts after the text); other printers get a page through Windows.
async function sendToPrinter(
  business: Business,
  printerName: string,
  receipt: Receipt,
  endMark?: string
): Promise<void> {
  if (business.printMode === 'escpos') {
    const logo = receipt.logo ? logoForPrinter(receipt.logo, business.paperWidthMm) : null
    await printRaw(
      printerName,
      buildEscPosReceipt(receipt, business.paperWidthMm, { logo, endMark })
    )
    return
  }
  await printHtml(
    renderReceiptHtml(receipt, business.paperWidthMm, {
      endMark,
      feedMm: business.receiptExtraMm
    }),
    printerName,
    business.paperWidthMm
  )
}

// The logo is decoration, so it is the current one, not a copy saved per receipt.
function receiptLogo(db: AppDatabase): string | null {
  const business = getBusiness(db)
  return business.logoOnReceipt ? business.logo : null
}

function currentHeader(db: AppDatabase): ReceiptHeader {
  const business = getBusiness(db)
  return {
    name: business.name,
    nit: business.nit,
    phone: business.phone,
    address: business.address,
    email: business.email,
    social: business.social,
    footer: business.receiptFooter
  }
}
