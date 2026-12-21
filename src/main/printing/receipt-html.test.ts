import { describe, expect, it } from 'vitest'
import type { Receipt } from '@shared/types'
import { escapeHtml, renderReceiptHtml } from './receipt-html'

const receipt: Receipt = {
  header: {
    name: 'Los Helechos',
    nit: '900.123.456-7',
    phone: null,
    address: null,
    footer: '¡Gracias por su visita!'
  },
  logo: null,
  receiptNumber: 124,
  paidAt: '2026-10-19T20:30:00.000Z',
  title: 'Mesa 5',
  cashierName: 'Manuela',
  items: [
    {
      name: 'Hamburguesa',
      quantity: 2,
      unitPrice: 32_000,
      lineTotal: 64_000,
      notes: null,
      modifiers: [
        { name: 'Tocineta', price: 4_000 },
        { name: 'Sin cebolla', price: 0 }
      ]
    },
    {
      name: '<b>Papas</b>',
      quantity: 1,
      unitPrice: 6_000,
      lineTotal: 6_000,
      notes: 'sin sal',
      modifiers: []
    }
  ],
  subtotal: 70_000,
  discountAmount: 0,
  taxRateBp: 0,
  taxAmount: 0,
  tipAmount: 0,
  deliveryFee: 0,
  total: 70_000,
  payments: [
    { method: 'Nequi', amount: 50_000, received: null, change: 0 },
    { method: 'Efectivo', amount: 20_000, received: 50_000, change: 30_000 }
  ],
  isCopy: false,
  isVoided: false
}

const text = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('renderReceiptHtml', () => {
  it('prints the business, number, lines, totals, payments and change', () => {
    const output = text(renderReceiptHtml(receipt, 80))
    expect(output).toContain('Los Helechos')
    expect(output).toContain('NIT: 900.123.456-7')
    expect(output).toContain('000124')
    expect(output).toContain('2 x $ 32.000')
    expect(output).toContain('Nequi $ 50.000')
    expect(output).toContain('Efectivo recibido $ 50.000')
    expect(output).toContain('Vueltas $ 30.000')
    expect(output).toContain('No es factura electrónica')
    expect(output).not.toContain('COPIA')
  })

  it('escapes text typed by users', () => {
    const html = renderReceiptHtml(receipt, 80)
    expect(html).toContain('&lt;b&gt;Papas&lt;/b&gt;')
    expect(html).not.toContain('<b>Papas</b>')
  })

  it('lists the chosen options under the product', () => {
    const output = text(renderReceiptHtml(receipt, 80))
    expect(output).toContain('+ Tocineta $ 4.000')
    expect(output).toContain('Sin cebolla')
  })

  it('marks voided sales', () => {
    expect(renderReceiptHtml({ ...receipt, isVoided: true }, 80)).toContain('*** ANULADA ***')
    expect(renderReceiptHtml(receipt, 80)).not.toContain('ANULADA')
  })

  it('marks reprints as copies', () => {
    expect(renderReceiptHtml({ ...receipt, isCopy: true }, 58)).toContain('*** COPIA ***')
  })

  it('shows the discount when there is one', () => {
    const output = text(renderReceiptHtml({ ...receipt, discountAmount: 7_000, total: 63_000 }, 80))
    expect(output).toContain('Descuento -$ 7.000')
    expect(text(renderReceiptHtml(receipt, 80))).not.toContain('Descuento')
  })

  it('omits tax and tip lines when they are zero', () => {
    const output = text(renderReceiptHtml(receipt, 80))
    expect(output).not.toContain('IVA')
    expect(output).not.toContain('Propina')
  })

  it('prints the logo, email and social network when the business has them', () => {
    const logo = 'data:image/png;base64,iVBORw0KGgo='
    const html = renderReceiptHtml(
      {
        ...receipt,
        logo,
        header: { ...receipt.header, email: 'hola@helechos.co', social: '@loshelechos' }
      },
      80
    )
    expect(html).toContain(`<img class="logo" src="${logo}"`)
    expect(text(html)).toContain('hola@helechos.co')
    expect(text(html)).toContain('@loshelechos')
    expect(renderReceiptHtml(receipt, 80)).not.toContain('<img')
  })
})

describe('escapeHtml', () => {
  it('escapes the five HTML special characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;'
    )
  })

  it('fits the printable width of the paper, not the whole paper', () => {
    expect(renderReceiptHtml(receipt, 80)).toContain('width: 72mm')
    expect(renderReceiptHtml(receipt, 58)).toContain('width: 48mm')
  })

  it('the test page ends with a mark to check that nothing was cut', () => {
    const html = renderReceiptHtml(receipt, 80, { endMark: '— FIN DE LA PRUEBA —' })
    expect(text(html).trim().endsWith('— FIN DE LA PRUEBA —')).toBe(true)
    expect(renderReceiptHtml(receipt, 80)).not.toContain('FIN DE LA PRUEBA')
  })

  it('feeds paper inside the receipt as a printed line, so the driver cannot squeeze it', () => {
    const html = renderReceiptHtml(receipt, 80, { feedMm: 35 })
    expect(html).toContain('<div class="feed" style="height: 35mm"></div>')
    expect(html).toContain('border-left: 2px solid #000')
    // The screen preview has no feed.
    expect(renderReceiptHtml(receipt, 80)).not.toContain('height: 35mm')
  })
})
