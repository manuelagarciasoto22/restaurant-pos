// Bill arithmetic, shared by the charge screen (live preview) and the main process
// (the numbers that are saved). Same function on both sides = same result.
// All amounts are integer pesos; rates are basis points (1900 = 19 %).

export function percentOf(amount: number, rateBp: number): number {
  return Math.round((amount * rateBp) / 10_000)
}

export type DiscountType = 'PERCENT' | 'AMOUNT'

// A whole-bill discount, as pesos. A percentage follows the subtotal as products
// are added; a fixed amount never makes the bill negative.
export function discountAmountFor(
  subtotal: number,
  type: DiscountType | null,
  value: number
): number {
  if (type === null) return 0
  const amount = type === 'PERCENT' ? percentOf(subtotal, value) : value
  return Math.min(Math.max(amount, 0), subtotal)
}

export type BillTotals = {
  subtotal: number
  discountAmount: number
  taxAmount: number
  tipAmount: number
  deliveryFee: number
  total: number
}

// RN-18/19/19a: prices exclude tax; tax and tip are both calculated on the
// product subtotal after the discount, so the tip never includes tax and nobody
// pays tax on money that was discounted. The delivery fee is added at the end:
// it has no tax, no tip and no discount (it is the delivery person's).
export function calculateBill(
  subtotal: number,
  discountAmount: number,
  taxRateBp: number,
  tipRateBp: number,
  deliveryFee = 0
): BillTotals {
  const base = subtotal - discountAmount
  const taxAmount = percentOf(base, taxRateBp)
  const tipAmount = percentOf(base, tipRateBp)
  return {
    subtotal,
    discountAmount,
    taxAmount,
    tipAmount,
    deliveryFee,
    total: base + taxAmount + tipAmount + deliveryFee
  }
}

export type Tender = {
  methodId: string
  isCash: boolean
  // For cash: what the customer handed over (the 100.000 bill).
  // For anything else: the exact amount charged.
  amount: number
}

export type Settlement =
  | {
      ok: true
      nonCashTotal: number
      // The part of the bill paid in cash: what the drawer keeps (RN-26).
      cashApplied: number
      cashReceived: number
      change: number
    }
  | { ok: false; error: string; remaining: number }

// RN-23, RN-25, RN-26: several methods can pay one bill, it closes only when
// fully covered, and change only ever comes out of cash.
export function settlePayments(total: number, tenders: Tender[]): Settlement {
  const nonCashTotal = tenders.filter((t) => !t.isCash).reduce((sum, t) => sum + t.amount, 0)
  const cashReceived = tenders.filter((t) => t.isCash).reduce((sum, t) => sum + t.amount, 0)
  const hasCash = tenders.some((t) => t.isCash)

  if (tenders.some((t) => t.amount <= 0)) {
    return { ok: false, error: 'Cada pago debe ser mayor que cero', remaining: total }
  }
  // A card or transfer cannot be "over-charged" to give change back.
  if (nonCashTotal > total) {
    return {
      ok: false,
      error: 'Los pagos que no son en efectivo superan el total',
      remaining: total - nonCashTotal
    }
  }

  const dueInCash = total - nonCashTotal
  if (hasCash && dueInCash === 0) {
    return { ok: false, error: 'La cuenta ya está cubierta sin el efectivo', remaining: 0 }
  }
  if (cashReceived < dueInCash) {
    const remaining = dueInCash - cashReceived
    return { ok: false, error: 'Falta dinero para cubrir la cuenta', remaining }
  }

  return {
    ok: true,
    nonCashTotal,
    cashApplied: dueInCash,
    cashReceived,
    change: cashReceived - dueInCash
  }
}
