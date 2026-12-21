import { eq } from 'drizzle-orm'
import type { Business } from '@shared/types'
import type { AppDatabase } from '../database/client'
import { businessSettings } from '../database/schema'
import { DEFAULT_BUSINESS_ID } from '../database/seed'

export function findBusiness(db: AppDatabase): Business | undefined {
  return db
    .select()
    .from(businessSettings)
    .where(eq(businessSettings.id, DEFAULT_BUSINESS_ID))
    .get()
}

export function updateBusiness(
  db: AppDatabase,
  changes: Partial<Omit<Business, 'id' | 'createdAt'>>
): void {
  db.update(businessSettings).set(changes).where(eq(businessSettings.id, DEFAULT_BUSINESS_ID)).run()
}
