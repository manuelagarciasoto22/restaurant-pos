import { randomUUID } from 'crypto'
import type { AppDatabase } from '../database/client'
import { auditLogs } from '../database/schema'
import { requireSession } from '../security/session'

export type AuditAction =
  | 'ORDER_CANCELLED'
  | 'ITEM_REMOVED'
  | 'ITEM_QUANTITY_REDUCED'
  | 'PRODUCT_PRICE_CHANGED'
  | 'DISCOUNT_APPLIED'
  | 'DISCOUNT_REMOVED'
  | 'ITEM_OPTIONS_CHANGED'
  | 'SALE_VOIDED'
  | 'ORDER_MOVED'
  | 'ITEMS_MOVED'
  | 'ORDERS_MERGED'
  | 'DELIVERY_FEE_CHANGED'
  | 'ORDER_TYPE_CHANGED'

type AuditEntry = {
  action: AuditAction
  entity: string
  entityId: string
  before?: unknown
  after?: unknown
}

// Records who did a sensitive action and what changed (RN-15, RF-019).
// Call it inside the same transaction as the change, so there is never a change
// without its record or a record of a change that did not happen.
export function recordAudit(db: AppDatabase, entry: AuditEntry): void {
  db.insert(auditLogs)
    .values({
      id: randomUUID(),
      userId: requireSession().id,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId,
      beforeData: entry.before === undefined ? null : JSON.stringify(entry.before),
      afterData: entry.after === undefined ? null : JSON.stringify(entry.after),
      createdAt: new Date().toISOString()
    })
    .run()
}
