import { Injectable } from '@nestjs/common';
import { VALIDATION_RULES } from '@repo/constants';
import { Order } from '../../order/entities/order.entity.js';
import {
  PAYMENT_STATUS_CASE_SQL,
  PAYMENT_STATUS_JOINS_SQL,
} from '../../order/repositories/order.repository.js';
import { BaseRepository } from '../../../common/repositories/base.repository.js';

/** The Overview KPIs in one row; `paidRevenue` is the exact decimal as text. */
export interface DashboardSummaryRow {
  pendingOrderCount: number;
  awaitingPaymentCount: number;
  paidRevenue: string;
  paidOrderCount: number;
  activeProductCount: number;
  productCount: number;
  lowStockCount: number;
}

/**
 * Every Overview KPI in one statement. Plain SQL skips the soft-delete filter,
 * so each table states `deleted_at is null`, except `productCount`, which
 * counts deleted products too. `paidOrderCount` counts PAID CHARGE rows: an
 * order has at most one (`payments_order_id_paid_charge_unique`). Parameter:
 * the low-stock threshold.
 */
const SUMMARY_SQL = `select
  (select count(*)::int from orders o
     where o.deleted_at is null and o.status = 'PENDING') as "pendingOrderCount",
  (select count(*)::int from orders o
     ${PAYMENT_STATUS_JOINS_SQL}
     where o.deleted_at is null and o.status = 'PENDING' and c.method <> 'COD'
       and ${PAYMENT_STATUS_CASE_SQL} in ('UNPAID', 'PENDING', 'FAILED')) as "awaitingPaymentCount",
  (select count(*)::int from payments p
     join orders o on o.id = p.order_id and o.deleted_at is null
     where p.deleted_at is null and p.type = 'CHARGE' and p.status = 'PAID') as "paidOrderCount",
  (select (coalesce(sum(p.amount) filter (where p.type = 'CHARGE'), 0)
         - coalesce(sum(p.amount) filter (where p.type = 'REFUND'), 0))::text
     from payments p
     join orders o on o.id = p.order_id and o.deleted_at is null
     where p.deleted_at is null and p.status = 'PAID') as "paidRevenue",
  (select count(*)::int from products
     where deleted_at is null and status = 'ACTIVE') as "activeProductCount",
  (select count(*)::int from products) as "productCount",
  (select count(*)::int from product_variants v
     join products pr on pr.id = v.product_id and pr.deleted_at is null
     where v.deleted_at is null
       and v.stock_quantity - v.reserved_quantity <= ?) as "lowStockCount"`;

@Injectable()
export class DashboardRepository extends BaseRepository<Order> {
  protected readonly entity = Order;

  summary(): Promise<DashboardSummaryRow> {
    return this.selectRow<DashboardSummaryRow>(SUMMARY_SQL, [
      VALIDATION_RULES.INVENTORY.LOW_STOCK_THRESHOLD,
    ]);
  }
}
