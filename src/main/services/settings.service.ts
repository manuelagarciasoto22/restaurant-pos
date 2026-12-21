import {
  businessInputSchema,
  logoInputSchema,
  printingSettingsSchema
} from '@shared/schemas/business.schema'
import type { Business } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { findBusiness, updateBusiness } from '../repositories/settings.repository'

export function getBusiness(db: AppDatabase): Business {
  const business = findBusiness(db)
  // The seed always creates this row, so missing it means the database is broken.
  if (!business) throw new Error('business_settings row is missing')
  return business
}

export function editBusiness(db: AppDatabase, input: unknown): Business {
  getBusiness(db)
  updateBusiness(db, { ...businessInputSchema.parse(input), updatedAt: new Date().toISOString() })
  return getBusiness(db)
}

export function setLogo(db: AppDatabase, input: unknown): Business {
  getBusiness(db)
  updateBusiness(db, { ...logoInputSchema.parse(input), updatedAt: new Date().toISOString() })
  return getBusiness(db)
}

export function editPrintingSettings(db: AppDatabase, input: unknown): Business {
  getBusiness(db)
  updateBusiness(db, {
    ...printingSettingsSchema.parse(input),
    updatedAt: new Date().toISOString()
  })
  return getBusiness(db)
}
