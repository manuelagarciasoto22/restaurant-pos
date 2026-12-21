import { formatMoney } from '@shared/money'
import type { Receipt } from '@shared/types'

// ESC/POS: the command language of thermal receipt printers (Epson and compatibles
// such as Digital POS, Xprinter, 3nStar). Sending these bytes straight to the
// printer skips the Windows driver, so its paper saving and page sizes no longer
// matter, and the cut is a command: the printer feeds the paper to its own cutter
// and cuts right after the text.

const ESC = 0x1b
const GS = 0x1d
const LF = 0x0a

// Characters per line with the standard font (12 x 24 dots).
export function columnsFor(paperWidthMm: number): number {
  return paperWidthMm === 58 ? 32 : 48
}

// Printable width in dots (8 dots per mm).
export function dotsFor(paperWidthMm: number): number {
  return paperWidthMm === 58 ? 384 : 576
}

// Code page 850 (ESC t 2): the one with Spanish letters that Epson-compatible
// printers support. Anything else is written without its accent or as "?".
const CP850: Record<string, number> = {
  Ç: 0x80,
  ü: 0x81,
  é: 0x82,
  â: 0x83,
  ä: 0x84,
  à: 0x85,
  å: 0x86,
  ç: 0x87,
  ê: 0x88,
  ë: 0x89,
  è: 0x8a,
  ï: 0x8b,
  î: 0x8c,
  ì: 0x8d,
  Ä: 0x8e,
  Å: 0x8f,
  É: 0x90,
  ô: 0x93,
  ö: 0x94,
  ò: 0x95,
  û: 0x96,
  ù: 0x97,
  Ö: 0x99,
  Ü: 0x9a,
  á: 0xa0,
  í: 0xa1,
  ó: 0xa2,
  ú: 0xa3,
  ñ: 0xa4,
  Ñ: 0xa5,
  ª: 0xa6,
  º: 0xa7,
  '¿': 0xa8,
  '¡': 0xad,
  Á: 0xb5,
  Â: 0xb6,
  À: 0xb7,
  Ê: 0xd2,
  È: 0xd4,
  Í: 0xd6,
  Ó: 0xe0,
  Ô: 0xe2,
  Ò: 0xe3,
  Ú: 0xe9,
  Ù: 0xeb,
  '°': 0xf8,
  '·': 0xfa
}

const REPLACEMENTS: Record<string, string> = {
  '—': '-',
  '–': '-',
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
  '…': '...',
  ' ': ' ', // the space Intl puts in "$ 84.000"
  ' ': ' ' // and in "11:40 p. m."
}

export function encodeCp850(text: string): number[] {
  const bytes: number[] = []
  for (const original of text) {
    const char = REPLACEMENTS[original] ?? original
    for (const c of char) {
      const code = c.charCodeAt(0)
      if (code >= 0x20 && code < 0x7f) bytes.push(code)
      else if (CP850[c] !== undefined) bytes.push(CP850[c])
      else {
        const plain = c.normalize('NFD').replace(/[̀-ͯ]/g, '')
        const plainCode = plain.charCodeAt(0)
        bytes.push(plain.length > 0 && plainCode >= 0x20 && plainCode < 0x7f ? plainCode : 0x3f)
      }
    }
  }
  return bytes
}

// Splits text into lines of at most `width` characters, by words when possible.
export function wrap(text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (word.length > width) {
      if (line) lines.push(line)
      for (let i = 0; i < word.length; i += width) lines.push(word.slice(i, i + width))
      line = lines.pop() ?? ''
      continue
    }
    if (!line) line = word
    else if (line.length + 1 + word.length <= width) line += ` ${word}`
    else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines.length > 0 ? lines : ['']
}

// "Subtotal          $ 160.000": label on the left, value on the right. A value
// that does not fit next to the label goes on its own line, aligned right.
export function twoColumns(left: string, right: string, width: number): string[] {
  if (left.length + 1 + right.length <= width) {
    return [left + ' '.repeat(width - left.length - right.length) + right]
  }
  return [...wrap(left, width), ...wrap(right, width).map((line) => line.padStart(width))]
}

const dateFormatter = new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short' })

// A 1-bit image ready for the printer: `rows` of `bytesPerRow`, bit 7 = leftmost dot.
export type RasterImage = { widthDots: number; height: number; data: Uint8Array }

class Builder {
  private bytes: number[] = []

  raw(...values: number[]): this {
    this.bytes.push(...values)
    return this
  }

  align(where: 'left' | 'center'): this {
    return this.raw(ESC, 0x61, where === 'center' ? 1 : 0)
  }

  bold(on: boolean): this {
    return this.raw(ESC, 0x45, on ? 1 : 0)
  }

  // GS ! n: bits 0-3 height, 4-7 width (0 = normal size).
  size(widthTimes: 1 | 2, heightTimes: 1 | 2): this {
    return this.raw(GS, 0x21, ((widthTimes - 1) << 4) | (heightTimes - 1))
  }

  line(text = ''): this {
    return this.raw(...encodeCp850(text), LF)
  }

  lines(texts: string[]): this {
    for (const text of texts) this.line(text)
    return this
  }

  // GS v 0: raster image, sent in bands so small printer buffers can take it.
  image(image: RasterImage): this {
    const bytesPerRow = image.widthDots / 8
    const BAND = 128
    for (let top = 0; top < image.height; top += BAND) {
      const rows = Math.min(BAND, image.height - top)
      this.raw(GS, 0x76, 0x30, 0, bytesPerRow & 0xff, bytesPerRow >> 8, rows & 0xff, rows >> 8)
      const start = top * bytesPerRow
      for (let i = start; i < start + rows * bytesPerRow; i++) this.raw(image.data[i])
    }
    return this
  }

  build(): Uint8Array {
    return Uint8Array.from(this.bytes)
  }
}

// Pure function: the receipt as the bytes a thermal printer understands. Same
// content and order as the HTML receipt (receipt-html.ts).
export function buildEscPosReceipt(
  receipt: Receipt,
  paperWidthMm: number,
  options: { logo?: RasterImage | null; endMark?: string } = {}
): Uint8Array {
  const width = columnsFor(paperWidthMm)
  const { header } = receipt
  const out = new Builder()
  const separator = '-'.repeat(width)

  out.raw(ESC, 0x40) // initialize: clears any style left by a previous job
  out.raw(ESC, 0x74, 2) // code page 850 (Spanish letters)

  out.align('center')
  if (options.logo) out.image(options.logo).line()

  // The name in double size when it fits, otherwise in bold.
  if (header.name.length * 2 <= width) out.size(2, 2).bold(true).line(header.name).size(1, 1)
  else out.bold(true).lines(wrap(header.name, width))
  out.bold(false)
  if (header.nit) out.lines(wrap(`NIT: ${header.nit}`, width))
  if (header.address) out.lines(wrap(header.address, width))
  if (header.phone) out.lines(wrap(`Tel: ${header.phone}`, width))
  if (header.email) out.lines(wrap(header.email, width))
  if (header.social) out.lines(wrap(header.social, width))
  if (receipt.isVoided) out.bold(true).line('*** ANULADA ***').bold(false)
  if (receipt.isCopy) out.line('*** COPIA ***')

  out.align('left').line(separator)
  out.lines(twoColumns('Factura N.º', String(receipt.receiptNumber).padStart(6, '0'), width))
  out.lines(twoColumns('Fecha', dateFormatter.format(new Date(receipt.paidAt)), width))
  out.lines(twoColumns('Cuenta', receipt.title, width))
  out.lines(twoColumns('Atendió', receipt.cashierName, width))
  out.line(separator)

  for (const item of receipt.items) {
    out.bold(true).lines(wrap(item.name, width)).bold(false)
    for (const modifier of item.modifiers) {
      const text =
        modifier.price > 0 ? `+ ${modifier.name} ${formatMoney(modifier.price)}` : modifier.name
      out.lines(wrap(text, width - 2).map((line) => `  ${line}`))
    }
    out.lines(
      twoColumns(
        `${item.quantity} x ${formatMoney(item.unitPrice)}`,
        formatMoney(item.lineTotal),
        width
      )
    )
    if (item.notes) out.lines(wrap(item.notes, width - 2).map((line) => `  ${line}`))
  }

  out.line(separator)
  out.lines(twoColumns('Subtotal', formatMoney(receipt.subtotal), width))
  if (receipt.discountAmount > 0) {
    out.lines(twoColumns('Descuento', `-${formatMoney(receipt.discountAmount)}`, width))
  }
  if (receipt.taxAmount > 0) {
    out.lines(twoColumns(`IVA ${receipt.taxRateBp / 100}%`, formatMoney(receipt.taxAmount), width))
  }
  if (receipt.tipAmount > 0) out.lines(twoColumns('Propina', formatMoney(receipt.tipAmount), width))
  if (receipt.deliveryFee > 0) {
    out.lines(twoColumns('Domicilio', formatMoney(receipt.deliveryFee), width))
  }
  out.bold(true).size(1, 2)
  out.lines(twoColumns('TOTAL', formatMoney(receipt.total), width))
  out.size(1, 1).bold(false)

  out.line(separator)
  for (const payment of receipt.payments) {
    if (payment.received !== null) {
      out.lines(twoColumns(`${payment.method} recibido`, formatMoney(payment.received), width))
      if (payment.change > 0) out.lines(twoColumns('Vueltas', formatMoney(payment.change), width))
    } else {
      out.lines(twoColumns(payment.method, formatMoney(payment.amount), width))
    }
  }
  out.line(separator)

  out.align('center')
  if (header.footer) out.lines(wrap(header.footer, width))
  out.lines(wrap('Documento POS. No es factura electrónica.', width))
  if (options.endMark) out.bold(true).line(options.endMark).bold(false)

  // GS V 66 n: the printer feeds the paper to its own cutter (it knows how far
  // that is) plus n dots, and makes a partial cut. No guessing millimeters.
  out.raw(LF, LF)
  out.raw(GS, 0x56, 66, 0)
  return out.build()
}
