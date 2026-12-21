import { describe, expect, it } from 'vitest'
import type { Receipt } from '@shared/types'
import { buildEscPosReceipt, encodeCp850, twoColumns, wrap } from './escpos'
import { logoSize, toRaster } from './raster'

const receipt: Receipt = {
  header: {
    name: 'Los Helechos',
    nit: null,
    phone: '3212548898',
    address: null,
    email: 'helechosantaelena@gmail.com',
    social: '@loshelechosantaelena',
    footer: '¡Gracias por su visita!'
  },
  logo: null,
  receiptNumber: 56,
  paidAt: '2026-10-30T04:40:00.000Z',
  title: 'Comer en el lugar · Dahyana',
  cashierName: 'Veronica',
  items: [
    {
      name: 'Promo hamburguesa',
      quantity: 2,
      unitPrice: 42_000,
      lineTotal: 84_000,
      notes: 'Sin cebolla',
      modifiers: [{ name: 'Queso extra', price: 3_000 }]
    },
    {
      name: 'Whisky black and white media',
      quantity: 1,
      unitPrice: 60_000,
      lineTotal: 60_000,
      notes: null,
      modifiers: []
    }
  ],
  subtotal: 144_000,
  discountAmount: 0,
  taxRateBp: 0,
  taxAmount: 0,
  tipAmount: 14_400,
  deliveryFee: 0,
  total: 158_400,
  payments: [
    { method: 'Nequi', amount: 58_400, received: null, change: 0 },
    { method: 'Efectivo', amount: 100_000, received: 120_000, change: 20_000 }
  ],
  isCopy: true,
  isVoided: false
}

// Reads the printed text back from the bytes: drops ESC/GS commands, decodes the
// few CP850 letters used here and splits by line feeds.
const CP850_BACK: Record<number, string> = {
  0xa0: 'á',
  0xa1: 'í',
  0xa2: 'ó',
  0xa3: 'ú',
  0x82: 'é',
  0xa4: 'ñ',
  0xa7: 'º',
  0xad: '¡',
  0xfa: '·'
}
function printedLines(bytes: Uint8Array): string[] {
  const lines: string[] = []
  let line = ''
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (b === 0x1b) {
      const command = bytes[i + 1]
      i += command === 0x40 ? 1 : 2 // ESC @ has no argument; ESC a/E/t have one
    } else if (b === 0x1d) {
      const command = bytes[i + 1]
      if (command === 0x76) {
        const bytesPerRow = bytes[i + 4] + bytes[i + 5] * 256
        const rows = bytes[i + 6] + bytes[i + 7] * 256
        i += 7 + bytesPerRow * rows
      } else i += 2 // GS ! n, GS V m (n follows for m = 66)
      if (command === 0x56) i += 1
    } else if (b === 0x0a) {
      lines.push(line)
      line = ''
    } else line += CP850_BACK[b] ?? String.fromCharCode(b)
  }
  return lines
}

describe('ESC/POS receipt', () => {
  const bytes = buildEscPosReceipt(receipt, 80, { endMark: '— FIN DE LA PRUEBA —' })
  const lines = printedLines(bytes)

  it('starts by resetting the printer and choosing the Spanish code page', () => {
    expect([...bytes.slice(0, 5)]).toEqual([0x1b, 0x40, 0x1b, 0x74, 2])
  })

  it('ends by asking the printer to feed to its cutter and cut', () => {
    expect([...bytes.slice(-4)]).toEqual([0x1d, 0x56, 66, 0])
  })

  it('uses the 48 columns of 80 mm paper and never goes past them', () => {
    expect(Math.max(...lines.map((line) => line.length))).toBe(48)
    expect(lines).toContain('Factura N.º' + ' '.repeat(31) + '000056')
  })

  it('prints every part, from the header to the end mark, in order', () => {
    const text = lines.join('\n')
    const order = [
      'Los Helechos',
      'Tel: 3212548898',
      '@loshelechosantaelena',
      '*** COPIA ***',
      'Comer en el lugar · Dahyana',
      'Atendió',
      'Promo hamburguesa',
      '  + Queso extra $ 3.000',
      '2 x $ 42.000',
      '  Sin cebolla',
      'Whisky black and white media',
      'Subtotal',
      'Propina',
      'TOTAL',
      'Nequi',
      'Efectivo recibido',
      'Vueltas',
      '¡Gracias por su visita!',
      '— FIN DE LA PRUEBA —'.replace(/—/g, '-')
    ]
    let from = 0
    for (const part of order) {
      const at = text.indexOf(part, from)
      expect(at, part).toBeGreaterThanOrEqual(0)
      from = at
    }
  })

  it('puts the amounts on the right edge', () => {
    expect(lines).toContain('TOTAL' + ' '.repeat(34) + '$ 158.400')
    expect(lines).toContain('Vueltas' + ' '.repeat(33) + '$ 20.000')
  })

  it('uses 32 columns on 58 mm paper', () => {
    const narrow = printedLines(buildEscPosReceipt(receipt, 58))
    expect(Math.max(...narrow.map((line) => line.length))).toBe(32)
  })
})

describe('text helpers', () => {
  it('writes Spanish letters with code page 850 and simplifies the rest', () => {
    expect(encodeCp850('ñÑáéíóú¡¿º')).toEqual([
      0xa4, 0xa5, 0xa0, 0x82, 0xa1, 0xa2, 0xa3, 0xad, 0xa8, 0xa7
    ])
    expect(encodeCp850('$ 84.000 — ok')).toEqual([...Buffer.from('$ 84.000 - ok')])
    expect(encodeCp850('ž€')).toEqual([0x7a, 0x3f]) // z without accent, € unknown
  })

  it('wraps by words and keeps long values on the right', () => {
    expect(wrap('Whisky black and white media doble', 16)).toEqual([
      'Whisky black and',
      'white media',
      'doble'
    ])
    expect(twoColumns('Cuenta', 'Comer en el lugar · Dahyana Restrepo', 32)).toEqual([
      'Cuenta',
      '     Comer en el lugar · Dahyana',
      '                        Restrepo'
    ])
  })
})

describe('logo for the printer', () => {
  it('turns dark pixels into dots and light or transparent ones into paper', () => {
    // 2 x 1 image: black opaque, then black fully transparent.
    const pixels = Uint8Array.from([0, 0, 0, 255, 0, 0, 0, 0])
    const raster = toRaster(pixels, 2, 1)
    expect(raster.widthDots).toBe(8)
    expect([...raster.data]).toEqual([0b1000_0000])
  })

  it('fits within 60 % of the width and 25 mm of height', () => {
    expect(logoSize(512, 512, 576)).toEqual({ width: 200, height: 200 })
    expect(logoSize(1000, 200, 576)).toEqual({ width: 345, height: 69 })
  })

  it('a logo becomes a raster image inside the receipt', () => {
    const logo = toRaster(new Uint8Array(16 * 2 * 4), 16, 2)
    const bytes = buildEscPosReceipt(receipt, 80, { logo })
    const at = bytes.findIndex((b, i) => b === 0x1d && bytes[i + 1] === 0x76)
    expect([...bytes.slice(at, at + 8)]).toEqual([0x1d, 0x76, 0x30, 0, 2, 0, 2, 0])
  })
})
