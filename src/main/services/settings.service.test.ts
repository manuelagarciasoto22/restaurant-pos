import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { beforeEach, describe, expect, it } from 'vitest'
import type { AppDatabase } from '../database/client'
import * as schema from '../database/schema'
import { seedDatabase } from '../database/seed'
import { editBusiness, editPrintingSettings, getBusiness, setLogo } from './settings.service'

let db: AppDatabase
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk'

beforeEach(() => {
  db = drizzle(new Database(':memory:'), { schema }) as AppDatabase
  migrate(db, { migrationsFolder: 'src/main/database/migrations' })
  seedDatabase(db)
})

const info = {
  name: 'El Fogón',
  nit: '900.1',
  phone: '300 123 4567',
  address: 'Calle 10 # 5-20',
  taxEnabled: false,
  taxRateBp: 1900,
  tipEnabled: true,
  tipRateBp: 1000
}

describe('business information', () => {
  it('saves email and social network, both optional', () => {
    editBusiness(db, { ...info, email: 'hola@fogon.co', social: '@elfogon' })
    expect(getBusiness(db)).toMatchObject({
      name: 'El Fogón',
      email: 'hola@fogon.co',
      social: '@elfogon'
    })
    editBusiness(db, { ...info, email: '', social: '' })
    expect(getBusiness(db)).toMatchObject({ email: null, social: null })
  })

  it('rejects an invalid email', () => {
    expect(() => editBusiness(db, { ...info, email: 'hola' })).toThrow()
  })
})

describe('logo', () => {
  it('starts without a logo and printing it on receipts on', () => {
    expect(getBusiness(db)).toMatchObject({ logo: null, logoOnReceipt: true })
  })

  it('saves and removes the logo', () => {
    expect(setLogo(db, { logo: PNG, logoOnReceipt: false })).toMatchObject({
      logo: PNG,
      logoOnReceipt: false
    })
    expect(setLogo(db, { logo: null, logoOnReceipt: true }).logo).toBeNull()
  })

  it('only accepts images', () => {
    expect(() =>
      setLogo(db, { logo: 'data:text/html;base64,PHNjcmlwdD4=', logoOnReceipt: true })
    ).toThrow()
    expect(() => setLogo(db, { logo: 'javascript:alert(1)', logoOnReceipt: true })).toThrow()
  })
})

describe('printing', () => {
  it('a new business feeds 35 mm before the cut, and it can be changed', () => {
    expect(getBusiness(db).receiptExtraMm).toBe(35)
    const saved = editPrintingSettings(db, {
      printerName: 'Digital POS E200i',
      paperWidthMm: 80,
      receiptFooter: '¡Gracias!',
      receiptExtraMm: 50
    })
    expect(saved).toMatchObject({ printerName: 'Digital POS E200i', receiptExtraMm: 50 })
  })

  it('keeps the extra space within 0 and 150 mm', () => {
    const base = { printerName: null, paperWidthMm: 80, receiptFooter: '' }
    expect(() => editPrintingSettings(db, { ...base, receiptExtraMm: -1 })).toThrow()
    expect(() => editPrintingSettings(db, { ...base, receiptExtraMm: 200 })).toThrow()
  })
})
