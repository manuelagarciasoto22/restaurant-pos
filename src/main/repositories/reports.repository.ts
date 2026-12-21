import type { ReportRange } from '@shared/schemas/report.schema'
import type { SalesReport } from '@shared/types'
import type { AppDatabase } from '../database/client'

// Report queries are aggregations (sum, count, group by): plain SQL reads clearer
// here than the query builder, and SQLite does the work instead of the app.
// Every query only counts bills charged inside the period. "Net sales" are products
// minus discounts, without tax or tip. Product and category rankings use the
// product lines, before the whole-bill discount. Dates are stored in UTC;
// 'localtime' groups them by the restaurant's day and hour.

const PAID_IN_RANGE = `o.status = 'PAID' and o.paid_at >= @from and o.paid_at < @to`

type Row = Record<string, number | string | null>

function all<T extends Row>(db: AppDatabase, sql: string, range: ReportRange): T[] {
  return db.$client.prepare(sql).all(range) as T[]
}

function one<T extends Row>(db: AppDatabase, sql: string, range: ReportRange): T {
  return db.$client.prepare(sql).get(range) as T
}

export function querySummary(db: AppDatabase, range: ReportRange): SalesReport['summary'] {
  const paid = one<{
    salesCount: number
    netSales: number
    discountTotal: number
    discountCount: number
    taxTotal: number
    tipTotal: number
    deliveryTotal: number
    deliveryCount: number
    collected: number
  }>(
    db,
    `select count(*) as salesCount,
            coalesce(sum(o.subtotal - o.discount_amount), 0) as netSales,
            coalesce(sum(o.discount_amount), 0) as discountTotal,
            coalesce(sum(o.discount_amount > 0), 0) as discountCount,
            coalesce(sum(o.tax_amount), 0) as taxTotal,
            coalesce(sum(o.tip_amount), 0) as tipTotal,
            coalesce(sum(o.delivery_fee), 0) as deliveryTotal,
            coalesce(sum(o.type = 'DELIVERY'), 0) as deliveryCount,
            coalesce(sum(o.total), 0) as collected
     from orders o where ${PAID_IN_RANGE}`,
    range
  )
  const cancelled = one<{ cancelledCount: number; cancelledValue: number }>(
    db,
    `select count(*) as cancelledCount, coalesce(sum(o.subtotal), 0) as cancelledValue
     from orders o
     where o.status = 'CANCELLED' and o.merged_into is null and o.cancelled_at >= @from and o.cancelled_at < @to`,
    range
  )
  // A voided sale is not a sale: it disappears from the sales above (status is no
  // longer PAID) and is counted here, on the day it was voided.
  const voided = one<{ voidCount: number; voidValue: number }>(
    db,
    `select count(*) as voidCount, coalesce(sum(o.total), 0) as voidValue
     from orders o
     where o.status = 'VOIDED' and o.voided_at >= @from and o.voided_at < @to`,
    range
  )
  return {
    ...paid,
    averageTicket: paid.salesCount > 0 ? Math.round(paid.netSales / paid.salesCount) : 0,
    ...cancelled,
    ...voided
  }
}

// A sale before `dayEndHour` belongs to the working day before (a bar at 1 a.m.).
export function querySalesByDay(
  db: AppDatabase,
  range: ReportRange,
  dayEndHour: number
): SalesReport['byDay'] {
  return all(
    db,
    `select date(o.paid_at, 'localtime', '-${Math.trunc(dayEndHour)} hours') as day,
            count(*) as salesCount,
            sum(o.subtotal - o.discount_amount) as netSales
     from orders o where ${PAID_IN_RANGE}
     group by day order by day`,
    range
  )
}

export function querySalesByHour(db: AppDatabase, range: ReportRange): SalesReport['byHour'] {
  return all(
    db,
    `select cast(strftime('%H', o.paid_at, 'localtime') as integer) as hour,
            count(*) as salesCount,
            sum(o.subtotal - o.discount_amount) as netSales
     from orders o where ${PAID_IN_RANGE}
     group by hour order by hour`,
    range
  )
}

// What came in through each method. Cash is the amount kept (change already
// subtracted, RN-26), so it matches the cash closing.
export function queryByPaymentMethod(
  db: AppDatabase,
  range: ReportRange
): SalesReport['byPaymentMethod'] {
  return all(
    db,
    `select pm.name as method, sum(p.amount) as total
     from payments p
     join orders o on o.id = p.order_id
     join payment_methods pm on pm.id = p.payment_method_id
     where ${PAID_IN_RANGE}
     group by pm.id order by total desc`,
    range
  )
}

// Grouped by product, not by name: a product renamed in the period still counts
// as one. The name shown is the most recent one it was sold with.
export function queryTopProducts(
  db: AppDatabase,
  range: ReportRange,
  limit: number
): SalesReport['topProducts'] {
  return db.$client
    .prepare(
      `select i.product_id as productId,
              (select i2.product_name from order_items i2
               where i2.product_id = i.product_id order by i2.added_at desc limit 1) as name,
              sum(i.quantity) as quantity,
              sum(i.line_total) as total
       from order_items i
       join orders o on o.id = i.order_id
       where ${PAID_IN_RANGE} and i.removed_at is null
       group by i.product_id
       order by quantity desc, total desc
       limit @limit`
    )
    .all({ ...range, limit }) as SalesReport['topProducts']
}

export function queryByCategory(db: AppDatabase, range: ReportRange): SalesReport['byCategory'] {
  return all(
    db,
    `select c.name as category, sum(i.quantity) as quantity, sum(i.line_total) as total
     from order_items i
     join orders o on o.id = i.order_id
     join products pr on pr.id = i.product_id
     join categories c on c.id = pr.category_id
     where ${PAID_IN_RANGE} and i.removed_at is null
     group by c.id order by total desc`,
    range
  )
}

// The waiter is who opened the bill; tips are theirs, so they are shown apart.
export function queryByWaiter(db: AppDatabase, range: ReportRange): SalesReport['byWaiter'] {
  return all(
    db,
    `select u.id as userId, u.name as name,
            count(*) as salesCount,
            sum(o.subtotal - o.discount_amount) as netSales,
            sum(o.tip_amount) as tips
     from orders o
     join users u on u.id = o.opened_by
     where ${PAID_IN_RANGE}
     group by u.id order by netSales desc`,
    range
  )
}
