import { formatMoney } from '@shared/money'
import type { Receipt } from '@shared/types'

// Product names and notes are typed by users: escape them so a name like
// "<b>Promo</b>" prints as text instead of becoming HTML.
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const dateFormatter = new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short' })

function row(left: string, right: string, className = ''): string {
  return `<div class="row ${className}"><span>${left}</span><span>${right}</span></div>`
}

// What a thermal printer can actually print on each paper width.
export function printableWidthMm(paperWidthMm: number): number {
  return paperWidthMm === 58 ? 48 : 72
}

// Pure function: receipt data in, HTML out. Kept apart from the printer so it can
// be tested without Electron and reused for a preview or a PDF later.
export function renderReceiptHtml(
  receipt: Receipt,
  paperWidthMm: number,
  options: {
    // The test page ends with a mark: if it comes out whole, no receipt is cut short.
    endMark?: string
    // Paper fed after the text so all of it passes the cutter, which sits a few cm
    // above the print head. It is a thin vertical line, not blank space: drivers
    // with "paper saving" (Digital POS E200i) squeeze out every blank strip, even
    // in the middle of a page, and a tiny dot at the end was not enough.
    feedMm?: number
  } = {}
): string {
  const { header } = receipt
  const e = escapeHtml

  const items = receipt.items
    .map(
      (item) =>
        `<div class="item">${e(item.name)}</div>` +
        // Options go under the product: "+ Tocineta $ 4.000" or "Sin cebolla".
        item.modifiers
          .map(
            (modifier) =>
              `<div class="note">${
                modifier.price > 0
                  ? `+ ${e(modifier.name)} ${formatMoney(modifier.price)}`
                  : e(modifier.name)
              }</div>`
          )
          .join('') +
        row(`${item.quantity} x ${formatMoney(item.unitPrice)}`, formatMoney(item.lineTotal)) +
        (item.notes ? `<div class="note">${e(item.notes)}</div>` : '')
    )
    .join('')

  const payments = receipt.payments
    .map((payment) =>
      payment.received !== null
        ? row(`${e(payment.method)} recibido`, formatMoney(payment.received)) +
          (payment.change > 0 ? row('Vueltas', formatMoney(payment.change)) : '')
        : row(e(payment.method), formatMoney(payment.amount))
    )
    .join('')

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<style>
  @page { size: ${paperWidthMm}mm auto; margin: 0; }
  * { box-sizing: border-box; }
  /* Thermal printers only print the middle of the paper: about 72 mm on 80 mm
     paper and 48 mm on 58 mm. Anything wider is cut off on the right. */
  body {
    margin: 0;
    padding: 1mm 1mm 4mm;
    width: ${printableWidthMm(paperWidthMm)}mm;
    font-family: 'Consolas', 'Courier New', monospace;
    font-size: ${paperWidthMm === 58 ? 10 : 12}px;
    line-height: 1.35;
    color: #000;
  }
  .center { text-align: center; }
  .title { font-size: 1.5em; font-weight: bold; }
  .logo { max-width: 60%; max-height: ${paperWidthMm === 58 ? 18 : 25}mm; filter: grayscale(1); }
  .row { display: flex; justify-content: space-between; gap: 6px; }
  .row span:first-child { flex-shrink: 0; }
  /* Long values (a bill name) wrap instead of running off the paper. */
  .row span:last-child { text-align: right; overflow-wrap: anywhere; }
  .item { margin-top: 3px; font-weight: bold; }
  .note { font-style: italic; padding-left: 8px; }
  .total { font-size: 1.4em; font-weight: bold; }
  hr { border: 0; border-top: 1px dashed #000; margin: 5px 0; }
  .feed { width: 0; margin: 4px auto 0; border-left: 2px solid #000; }
</style>
</head>
<body>
  ${receipt.logo ? `<div class="center"><img class="logo" src="${e(receipt.logo)}" alt=""></div>` : ''}
  <div class="center title">${e(header.name)}</div>
  ${header.nit ? `<div class="center">NIT: ${e(header.nit)}</div>` : ''}
  ${header.address ? `<div class="center">${e(header.address)}</div>` : ''}
  ${header.phone ? `<div class="center">Tel: ${e(header.phone)}</div>` : ''}
  ${header.email ? `<div class="center">${e(header.email)}</div>` : ''}
  ${header.social ? `<div class="center">${e(header.social)}</div>` : ''}
  ${receipt.isVoided ? '<div class="center title">*** ANULADA ***</div>' : ''}
  ${receipt.isCopy ? '<div class="center">*** COPIA ***</div>' : ''}
  <hr>
  ${row('Factura N.º', String(receipt.receiptNumber).padStart(6, '0'))}
  ${row('Fecha', dateFormatter.format(new Date(receipt.paidAt)))}
  ${row('Cuenta', e(receipt.title))}
  ${row('Atendió', e(receipt.cashierName))}
  <hr>
  ${items}
  <hr>
  ${row('Subtotal', formatMoney(receipt.subtotal))}
  ${receipt.discountAmount > 0 ? row('Descuento', `-${formatMoney(receipt.discountAmount)}`) : ''}
  ${receipt.taxAmount > 0 ? row(`IVA ${receipt.taxRateBp / 100}%`, formatMoney(receipt.taxAmount)) : ''}
  ${receipt.tipAmount > 0 ? row('Propina', formatMoney(receipt.tipAmount)) : ''}
  ${receipt.deliveryFee > 0 ? row('Domicilio', formatMoney(receipt.deliveryFee)) : ''}
  ${row('TOTAL', formatMoney(receipt.total), 'total')}
  <hr>
  ${payments}
  <hr>
  ${header.footer ? `<div class="center">${e(header.footer)}</div>` : ''}
  <div class="center">Documento POS. No es factura electrónica.</div>
  ${options.endMark ? `<div class="center title">${e(options.endMark)}</div>` : ''}
  ${options.feedMm ? `<div class="feed" style="height: ${Math.trunc(options.feedMm)}mm"></div>` : ''}
</body>
</html>`
}
