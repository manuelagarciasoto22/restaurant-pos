import { describe, expect, it } from 'vitest'
import { generateRecoveryCode, normalizeRecoveryCode } from './recovery-code'

describe('generateRecoveryCode', () => {
  it('has four groups of four readable characters', () => {
    expect(generateRecoveryCode()).toMatch(/^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){3}$/)
  })

  it('never repeats in practice', () => {
    const codes = new Set(Array.from({ length: 1000 }, generateRecoveryCode))
    expect(codes.size).toBe(1000)
  })
})

describe('normalizeRecoveryCode', () => {
  it('ignores case, spaces and dashes', () => {
    expect(normalizeRecoveryCode('k7qm 3xrp-9fht2wbn')).toBe('K7QM3XRP9FHT2WBN')
    expect(normalizeRecoveryCode('K7QM-3XRP-9FHT-2WBN')).toBe('K7QM3XRP9FHT2WBN')
  })
})
