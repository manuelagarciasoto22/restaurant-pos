import { describe, expect, it } from 'vitest'
import { calculateBill, discountAmountFor, percentOf, settlePayments, type Tender } from './billing'

const cash = (amount: number): Tender => ({ methodId: 'cash', isCash: true, amount })
const nequi = (amount: number): Tender => ({ methodId: 'nequi', isCash: false, amount })

describe('percentOf', () => {
  it('calculates basis points and rounds to whole pesos', () => {
    expect(percentOf(50_000, 1900)).toBe(9_500)
    expect(percentOf(33_333, 1000)).toBe(3_333)
    expect(percentOf(15, 1000)).toBe(2) // 1,5 rounds up
  })
})

describe('calculateBill', () => {
  it('adds tax and tip, both over the subtotal (RN-19a)', () => {
    // The example from docs: 50.000 + 19 % VAT + 10 % tip
    expect(calculateBill(50_000, 0, 1900, 1000)).toEqual({
      subtotal: 50_000,
      discountAmount: 0,
      taxAmount: 9_500,
      tipAmount: 5_000,
      deliveryFee: 0,
      total: 64_500
    })
  })

  it('leaves the subtotal alone with tax off and no tip', () => {
    expect(calculateBill(78_000, 0, 0, 0).total).toBe(78_000)
  })
})

describe('discounts', () => {
  it('turns a percentage or a fixed amount into pesos', () => {
    expect(discountAmountFor(48_000, 'PERCENT', 1000)).toBe(4_800)
    expect(discountAmountFor(48_000, 'AMOUNT', 5_000)).toBe(5_000)
    expect(discountAmountFor(48_000, null, 0)).toBe(0)
  })

  it('never discounts more than the subtotal', () => {
    expect(discountAmountFor(20_000, 'AMOUNT', 50_000)).toBe(20_000)
    expect(discountAmountFor(20_000, 'PERCENT', 15_000)).toBe(20_000)
  })

  it('tax and tip are calculated after the discount', () => {
    // 50.000 − 10.000 = 40.000 base; 19 % = 7.600; 10 % = 4.000
    expect(calculateBill(50_000, 10_000, 1900, 1000)).toEqual({
      subtotal: 50_000,
      discountAmount: 10_000,
      taxAmount: 7_600,
      tipAmount: 4_000,
      deliveryFee: 0,
      total: 51_600
    })
  })

  it('a 100 % discount leaves nothing to pay', () => {
    expect(calculateBill(30_000, 30_000, 1900, 1000).total).toBe(0)
  })
})

describe('settlePayments', () => {
  it('splits Nequi and cash, giving change only from cash (RN-26)', () => {
    // 78.000 bill: 50.000 by Nequi and a 100.000 bill
    expect(settlePayments(78_000, [nequi(50_000), cash(100_000)])).toEqual({
      ok: true,
      nonCashTotal: 50_000,
      cashApplied: 28_000,
      cashReceived: 100_000,
      change: 72_000
    })
  })

  it('accepts exact cash', () => {
    const result = settlePayments(78_000, [cash(78_000)])
    expect(result).toMatchObject({ ok: true, cashApplied: 78_000, change: 0 })
  })

  it('accepts exact non-cash payments without cash', () => {
    const result = settlePayments(78_000, [nequi(50_000), nequi(28_000)])
    expect(result).toMatchObject({ ok: true, cashApplied: 0, change: 0 })
  })

  it('rejects a bill that is not fully covered (RN-25)', () => {
    expect(settlePayments(78_000, [nequi(50_000)])).toMatchObject({ ok: false, remaining: 28_000 })
    expect(settlePayments(78_000, [cash(70_000)])).toMatchObject({ ok: false, remaining: 8_000 })
  })

  it('never gives change from a card or transfer', () => {
    expect(settlePayments(78_000, [nequi(100_000)])).toMatchObject({ ok: false })
  })

  it('rejects cash when other methods already cover the bill', () => {
    expect(settlePayments(78_000, [nequi(78_000), cash(10_000)])).toMatchObject({ ok: false })
  })

  it('rejects zero or negative payments', () => {
    expect(settlePayments(78_000, [cash(0)])).toMatchObject({ ok: false })
    expect(settlePayments(78_000, [nequi(-5_000), cash(100_000)])).toMatchObject({ ok: false })
  })
})

describe('delivery fee', () => {
  it('is added at the end, without tax or tip', () => {
    expect(calculateBill(50_000, 0, 1_900, 1_000, 6_000)).toEqual({
      subtotal: 50_000,
      discountAmount: 0,
      taxAmount: 9_500,
      tipAmount: 5_000,
      deliveryFee: 6_000,
      total: 70_500
    })
  })
})
