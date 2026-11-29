import { Inject, Injectable } from '@nestjs/common';
import { Outbox } from '@nestjs/outbox';
import {
  InventoryMovementType,
  type OrderPaymentStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
} from '@repo/constants';
import { Order } from '../entities/order.entity.js';
import { Payment } from '../entities/payment.entity.js';
import { InventoryMovement } from '../entities/inventory-movement.entity.js';
import { OUTBOX_TOPICS } from '../../../common/constants/outbox.constant.js';
import type {
  PaymentCheckoutExpirePayload,
  PaymentRefundPayload,
} from '../../../common/interfaces/outbox-payload.interface.js';
import { BaseRepository } from '../../../common/repositories/base.repository.js';
import type { ActorId } from '../../../common/utils/audit.util.js';
import type {
  ListOptions,
  SearchOptions,
} from '../../../common/interfaces/repository-options.interface.js';
import { PaginatedResult } from '../../../common/dto/pagination.dto.js';
import { QueryParams } from '../../../common/dto/query-params.dto.js';
import type { OrderFilters } from '../dto/order.schema.js';

/**
 * Locks the non-deleted CHARGE rows of one order (of one user's orders when
 * `byUser`), in id order, before the order row itself: `PaymentService.apply()`
 * locks a payment and then writes its order, so taking the same order avoids
 * a deadlock. Parameters: the user id when `byUser`, then the order's id or
 * order number.
 */
const lockChargesSql = (
  column: 'id' | 'order_number',
  byUser: boolean,
): string =>
  `select p.id from payments p
join orders o on o.id = p.order_id
where ${byUser ? 'o.user_id = ? and ' : ''}o.${column} = ? and o.deleted_at is null
  and p.type = 'CHARGE' and p.deleted_at is null
order by p.id
for update of p`;

/**
 * Locks one non-deleted order row by id or order number, whoever owns it.
 * Plain SQL, so no soft-delete filter on the customer or the shipping method
 * (which the ORM would apply through a join) can hide the order.
 */
const lockOrderSql = (column: 'id' | 'order_number'): string =>
  `select o.id from orders o where o.${column} = ? and o.deleted_at is null for update`;

export type EnqueueCheckoutExpire = (
  payload: PaymentCheckoutExpirePayload,
) => Promise<void>;

export type EnqueueRefund = (payload: PaymentRefundPayload) => Promise<void>;

/**
 * Joins, to `orders o`, the PAID refund and charge totals (`t.refunded`,
 * `t.charged`) and the newest CHARGE (`c.method`, `c.status`,
 * `c.checkout_session_id`) over the non-deleted payments.
 */
export const PAYMENT_STATUS_JOINS_SQL = `left join lateral (
  select coalesce(sum(p.amount) filter (where p.type = 'REFUND' and p.status = 'PAID'), 0) as refunded,
         coalesce(sum(p.amount) filter (where p.type = 'CHARGE' and p.status = 'PAID'), 0) as charged
  from payments p where p.order_id = o.id and p.deleted_at is null) t on true
left join lateral (
  select p.method, p.status, p.checkout_session_id from payments p
  where p.order_id = o.id and p.type = 'CHARGE' and p.deleted_at is null
  order by p.created_at desc limit 1) c on true`;

/**
 * The order's payment status as `OrderPaymentStatus` text, worked out exactly
 * as `paymentStatusOf` does, from the `t` and `c` of `PAYMENT_STATUS_JOINS_SQL`.
 */
export const PAYMENT_STATUS_CASE_SQL = `(case
  when t.refunded > 0 and t.refunded >= t.charged then 'REFUNDED'
  when t.refunded > 0 then 'PARTIALLY_REFUNDED'
  when c.status is null then 'UNPAID'
  when c.method = 'COD' and c.status = 'PENDING' then 'UNPAID'
  when c.method in ('CARD', 'PAYPAL') and c.status = 'PENDING' and c.checkout_session_id is null then 'UNPAID'
  else c.status::text end)`;

/**
 * The ids of a user's orders (every order when the user id is null) whose
 * payment status (worked out exactly as `paymentStatusOf` does, over the
 * non-deleted payments) equals the last parameter. Parameters:
 * `paymentStatusParams(userId, status)`.
 */
const PAYMENT_STATUS_IDS_SQL = `select o.id from orders o
${PAYMENT_STATUS_JOINS_SQL}
where (?::uuid is null or o.user_id = ?) and o.deleted_at is null and ${PAYMENT_STATUS_CASE_SQL} = ?`;

export const paymentStatusParams = (
  userId: string | null,
  status: OrderPaymentStatus,
): unknown[] => [userId, userId, status];

/** Order number, recipient and the customer's name and email, word by word, accents ignored. */
const ORDER_SEARCH: Omit<SearchOptions<Order>, 'term'> = {
  fields: [
    'orderNumber',
    'recipientName',
    'user.firstName',
    'user.lastName',
    'user.email',
  ],
  splitWords: true,
  ignoreAccents: true,
};

export interface CreateOrderData {
  userId: string;
  shippingMethodId: string;
  orderNumber: string;
  recipientName: string;
  recipientPhone: string;
  addressLine: string;
  ward: string;
  district: string;
  city: string;
  postalCode: string;
  shippingMethodName: string;
  shippingFee: string;
  tax: string;
  totalAmount: string;
  note: string | null;
  expiresAt: Date | null;
  items: {
    productVariantId: string;
    productName: string;
    productImage: string;
    variantName: string;
    unitPrice: string;
    discountAmount: string;
    quantity: number;
  }[];
  payment: { method: PaymentMethod; amount: string };
  movements: { productVariantId: string; quantity: number }[];
}

@Injectable()
export class OrderRepository extends BaseRepository<Order> {
  protected readonly entity = Order;

  // Property injection keeps BaseRepository's constructor, the only one that sees the ORM.
  @Inject(Outbox)
  private readonly outbox!: Outbox;

  /**
   * Runs `work` in one transaction and hands it functions that add a
   * `payment.checkout-expire` or `payment.refund` outbox message to that
   * transaction; wakes the relay after the commit when a message was added.
   */
  async transactionalWithOutbox<R>(
    work: (
      enqueueCheckoutExpire: EnqueueCheckoutExpire,
      enqueueRefund: EnqueueRefund,
    ) => Promise<R>,
  ): Promise<R> {
    let enqueued = false;
    const result = await this.inTransaction((tx) =>
      work(
        async (payload) => {
          await this.outbox.add<PaymentCheckoutExpirePayload>(tx, {
            topic: OUTBOX_TOPICS.PAYMENT_CHECKOUT_EXPIRE,
            key: payload.paymentId,
            payload,
          });
          enqueued = true;
        },
        async (payload) => {
          await this.outbox.add<PaymentRefundPayload>(tx, {
            topic: OUTBOX_TOPICS.PAYMENT_REFUND,
            key: payload.paymentId,
            payload,
          });
          enqueued = true;
        },
      ),
    );
    if (enqueued) this.outbox.notify();

    return result;
  }

  /** A PENDING REFUND row of the order, saved with the order. */
  async addRefund(
    order: Order,
    data: {
      method: PaymentMethod;
      amount: string;
      currency: string;
      refundReason?: string | null;
    },
    actorId: ActorId,
  ): Promise<Payment> {
    const refund = this.createRelated<Payment>(Payment.name, {
      order,
      type: PaymentType.REFUND,
      status: PaymentStatus.PENDING,
      ...data,
    });
    order.payments.add(refund);
    await this.save(order, actorId);
    return refund;
  }

  /**
   * Ids of the non-deleted PENDING, unshipped orders whose payment deadline is
   * at or before `cutoff` and with no charge the gateway holds, oldest
   * deadline first, leaving out `excludeIds`: the same test `OrderService`
   * repeats under the lock, so a row it would skip takes no place in the
   * batch.
   */
  findOverdueIds(
    cutoff: Date,
    limit: number,
    excludeIds: readonly string[] = [],
  ): Promise<string[]> {
    const excluded =
      excludeIds.length > 0
        ? `and o.id not in (${excludeIds.map(() => '?').join(', ')})`
        : '';
    return this.selectIds(
      `select o.id from orders o
where o.status = 'PENDING' and o.shipping_status = 'PENDING'
  and o.expires_at <= ? and o.deleted_at is null
  and not exists (
    select 1 from payments p
    where p.order_id = o.id and p.type = 'CHARGE' and p.status = 'PENDING'
      and p.transaction_id is not null
  )
  ${excluded}
order by o.expires_at
limit ?`,
      [cutoff, ...excludeIds, limit],
    );
  }

  /** Runs `work` in a persistence context of its own: callable outside a request (a job). */
  withOwnContext<R>(work: () => Promise<R>): Promise<R> {
    return this.inOwnContext(work);
  }

  /** The order of a payment, locked as `lockForStatusChange` locks it. */
  async lockForPayment(paymentId: string): Promise<Order | null> {
    const [orderId] = await this.selectIds(
      'select p.order_id as id from payments p where p.id = ? and p.deleted_at is null',
      [paymentId],
    );
    return orderId ? this.lockForStatusChange({ id: orderId }) : null;
  }

  /**
   * Any user's order, locked for an admin status change: its CHARGE rows,
   * then the order row. It loads with its payments and items as the admin's
   * `findAnyByIdOrNumber` reads it (soft-delete filter off), so an order of a
   * soft-deleted customer or shipping method can still change.
   */
  async lockForStatusChange(
    where: { id: string } | { orderNumber: string },
  ): Promise<Order | null> {
    const [column, value] =
      'id' in where
        ? (['id', where.id] as const)
        : (['order_number', where.orderNumber] as const);
    await this.selectIds(lockChargesSql(column, false), [value]);
    const [id] = await this.selectIds(lockOrderSql(column), [value]);
    if (!id) return null;

    return this.findOneBy(
      { id },
      { relations: ['payments', 'items'], includeDeleted: true },
    );
  }

  /**
   * One of the user's orders, locked for a cancel: its CHARGE rows first,
   * then the order row with its live payments. Its items load next with the
   * soft-delete filter off: MikroORM joins each item's variant to apply that
   * filter, which would drop an item whose variant was soft-deleted (and so
   * never release its stock).
   */
  async lockMineForCancel(
    userId: string,
    where: { id: string } | { orderNumber: string },
  ): Promise<Order | null> {
    const [column, value] =
      'id' in where
        ? (['id', where.id] as const)
        : (['order_number', where.orderNumber] as const);
    await this.selectIds(lockChargesSql(column, true), [userId, value]);

    const order = await this.findOneForUpdate(
      { ...where, user: userId },
      { relations: ['payments'] },
    );
    if (!order) return null;
    await this.findOneBy(
      { id: order.id },
      { relations: ['items'], includeDeleted: true },
    );

    return order;
  }

  /** Writes one RELEASE per item of the cancelled order, then saves it. */
  async saveCancelled(order: Order, actorId: ActorId): Promise<void> {
    for (const item of order.items.getItems()) {
      this.createRelated(InventoryMovement.name, {
        productVariant: item.productVariant,
        order,
        type: InventoryMovementType.RELEASE,
        quantity: item.quantity,
      });
    }
    await this.save(order, actorId);
  }

  async saveDelivered(order: Order, actorId: ActorId): Promise<void> {
    for (const item of order.items.getItems()) {
      this.createRelated(InventoryMovement.name, {
        productVariant: item.productVariant,
        order,
        type: InventoryMovementType.SALE,
        quantity: item.quantity,
      });
    }
    await this.save(order, actorId);
  }

  async existsByNumber(orderNumber: string): Promise<boolean> {
    return (
      (await this.findOneBy({ orderNumber }, { includeDeleted: true })) !== null
    );
  }

  reload(order: Order): Promise<Order | null> {
    return this.reloadEntity(order);
  }

  async findMine(
    userId: string,
    query: QueryParams,
    {
      search,
      status,
      shippingStatus,
      paymentStatus,
      sort,
      order,
    }: OrderFilters,
  ): Promise<PaginatedResult<Order>> {
    const where: ListOptions<Order>['where'] = { user: userId };
    if (status) where.status = status;
    if (shippingStatus) where.shippingStatus = shippingStatus;
    if (paymentStatus) {
      where.id = await this.selectIds(
        PAYMENT_STATUS_IDS_SQL,
        paymentStatusParams(userId, paymentStatus),
      );
    }

    return this.paginate(query, {
      where,
      search: { ...ORDER_SEARCH, term: search },
      relations: ['user', 'items', 'payments'],
      orderBy: { field: sort, direction: order },
    });
  }

  /**
   * Every order, for an active admin. `includeDeleted` keeps the orders of a
   * soft-deleted account; it also loads soft-deleted items and payments, which
   * nothing soft-deletes today.
   */
  async findAll(
    query: QueryParams,
    {
      search,
      status,
      shippingStatus,
      paymentStatus,
      sort,
      order,
    }: OrderFilters,
  ): Promise<PaginatedResult<Order>> {
    const where: ListOptions<Order>['where'] = {};
    if (status) where.status = status;
    if (shippingStatus) where.shippingStatus = shippingStatus;
    if (paymentStatus) {
      where.id = await this.selectIds(
        PAYMENT_STATUS_IDS_SQL,
        paymentStatusParams(null, paymentStatus),
      );
    }

    return this.paginate(query, {
      where,
      search: { ...ORDER_SEARCH, term: search },
      relations: ['user', 'items', 'payments'],
      orderBy: { field: sort, direction: order },
      includeDeleted: true,
    });
  }

  /** One of the user's orders, with its customer, items and payments. */
  findMineByIdOrNumber(
    userId: string,
    where: { id: string } | { orderNumber: string },
  ): Promise<Order | null> {
    return this.findOneBy(
      { ...where, user: userId },
      { relations: ['user', 'items', 'payments'] },
    );
  }

  /** Any order, for an active admin (soft-deleted relations kept, as `findAll`). */
  findAnyByIdOrNumber(
    where: { id: string } | { orderNumber: string },
  ): Promise<Order | null> {
    return this.findOneBy(where, {
      relations: ['user', 'items', 'payments'],
      includeDeleted: true,
    });
  }

  create(
    {
      userId,
      shippingMethodId,
      items,
      payment,
      movements,
      ...order
    }: CreateOrderData,
    actorId: ActorId,
  ): Promise<Order> {
    return this.createAndSave(
      {
        ...order,
        user: userId,
        shippingMethod: shippingMethodId,
        items: items.map(({ productVariantId, ...item }) => ({
          ...item,
          productVariant: productVariantId,
        })),
        payments: [payment],
        movements: movements.map(({ productVariantId, quantity }) => ({
          productVariant: productVariantId,
          type: InventoryMovementType.RESERVE,
          quantity,
        })),
      },
      actorId,
    );
  }
}
