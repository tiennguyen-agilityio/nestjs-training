import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PaymentType,
  ShippingStatus,
  VALIDATION_RULES,
} from '@repo/constants';
import {
  OrderRepository,
  type CreateOrderData,
  type EnqueueCheckoutExpire,
  type EnqueueRefund,
} from '../repositories/order.repository.js';
import { CartService } from '../../cart/services/cart.service.js';
import { ProductVariantService } from '../../product-variant/services/product-variant.service.js';
import { ShippingMethodService } from '../../shipping-method/services/shipping-method.service.js';
import { UserAddressService } from '../../user/services/user-address.service.js';
import { UserService } from '../../user/services/user.service.js';
import {
  ResponseOrderDto,
  ResponsePaymentDto,
} from '../dto/response-order.dto.js';
import { RefundService } from './refund.service.js';
import { ResponseOrderRowDto } from '../dto/response-order-row.dto.js';
import { ResponseOrderDetailDto } from '../dto/response-order-detail.dto.js';
import type { OrderQueryInput, PlaceOrderInput } from '../dto/order.schema.js';
import { PaginatedResult } from '../../../common/dto/pagination.dto.js';
import { mapPaginatedResult } from '../../../common/utils/pagination.util.js';
import type { CartItem } from '../../cart/entities/cart-item.entity.js';
import type { Order } from '../entities/order.entity.js';
import type { Payment } from '../entities/payment.entity.js';
import type { ProductVariant } from '../../product-variant/entities/product-variant.entity.js';
import { isPurchasable } from '../../product-variant/utils/purchasable.util.js';
import { availableQuantityOf } from '../../product-variant/utils/stock.util.js';
import { variantNameFrom } from '../../product-variant/utils/variant-name.util.js';
import { pricingOf } from '../../cart/utils/cart-pricing.util.js';
import { orderTotalsOf } from '../utils/order-pricing.util.js';
import { generateOrderNumber } from '../utils/order-number.util.js';
import { hasRefundLine, refundableCentsOf } from '../utils/refund-rule.util.js';
import {
  allowedShippingStatusesOf,
  allowedStatusesOf,
  orderMoveBlockOf,
  shippingMoveBlockOf,
  type OrderMoveBlock,
  type ShippingMoveBlock,
  type StatusFacts,
} from '../utils/order-status.util.js';
import type { ActorId } from '../../../common/utils/audit.util.js';
import {
  InvalidStateException,
  ItemNotFoundException,
  ValidationException,
} from '../../../common/exceptions/base.exception.js';
import type { ErrorDetailDto } from '../../../common/dto/error.dto.js';
import { ERROR_CODES } from '../../../common/constants/error-code.constant.js';
import {
  ERROR_DESCRIPTIONS,
  ERROR_MESSAGES,
} from '../../../common/constants/message.constant.js';

const SHOPPER_CANCELLABLE: ReadonlySet<OrderStatus> = new Set([
  OrderStatus.PENDING,
  OrderStatus.CONFIRMED,
]);

const ORDER_NUMBER_ATTEMPTS = 5;
const CANCELLED_REASON = 'Cancelled';
const EXPIRED_REASON = 'Payment window expired';
/**
 * How long after its deadline an order is cancelled: a checkout paid just
 * before the deadline gets this long for its webhook to confirm it, instead
 * of being cancelled and then refunded.
 */
export const ORDER_EXPIRY_GRACE_MS = 10 * 60_000;
const EXPIRING_METHODS = new Set([PaymentMethod.CARD, PaymentMethod.PAYPAL]);

const money = (amount: number): string => amount.toFixed(2);

/** A UUID is an id, anything else an orderNumber (never UUID-shaped). */
const whereOf = (
  idOrOrderNumber: string,
): { id: string } | { orderNumber: string } =>
  z.uuid().safeParse(idOrOrderNumber).success
    ? { id: idOrOrderNumber }
    : { orderNumber: idOrOrderNumber };

const primaryImageOf = (variant: ProductVariant): string | undefined =>
  variant.product.images
    .getItems()
    .find((image) => image.isPrimary && !image.deletedAt)?.url;

const statusFactsOf = (order: Order): StatusFacts => ({
  status: order.status,
  shippingStatus: order.shippingStatus,
  charges: order.payments
    .getItems()
    .filter((payment) => (payment.type as PaymentType) === PaymentType.CHARGE)
    .map((payment) => ({
      method: payment.method,
      status: payment.status,
      transactionId: payment.transactionId,
    })),
  hasRefund: hasRefundLine({
    payments: order.payments.getItems().map((payment) => ({
      type: payment.type,
      method: payment.method,
      status: payment.status,
      amount: payment.amount,
    })),
  }),
});

/**
 * Still overdue under the lock, as `OrderRepository.findOverdueIds` selects:
 * PENDING and not shipped, its deadline at or before `cutoff`, and no charge
 * the gateway holds (a held charge clears the deadline, but a row changed by
 * hand must not be cancelled either).
 */
const isOverdue = (order: Order, cutoff: Date): boolean =>
  (order.status as OrderStatus) === OrderStatus.PENDING &&
  (order.shippingStatus as ShippingStatus) === ShippingStatus.PENDING &&
  order.expiresAt !== null &&
  order.expiresAt.getTime() <= cutoff.getTime() &&
  !order.payments
    .getItems()
    .some(
      (payment) =>
        (payment.type as PaymentType) === PaymentType.CHARGE &&
        (payment.status as PaymentStatus) === PaymentStatus.PENDING &&
        Boolean(payment.transactionId),
    );

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);

  constructor(
    private readonly orderRepository: OrderRepository,
    private readonly cartService: CartService,
    private readonly productVariantService: ProductVariantService,
    private readonly shippingMethodService: ShippingMethodService,
    private readonly userAddressService: UserAddressService,
    private readonly userService: UserService,
    private readonly refundService: RefundService,
  ) {}

  /** The caller's own orders only, whatever their role (`findAll` lists every order). */
  async findMine(
    userId: string,
    { page, limit, ...filters }: OrderQueryInput,
  ): Promise<PaginatedResult<ResponseOrderRowDto>> {
    const result = await this.orderRepository.findMine(
      userId,
      { page, limit },
      filters,
    );

    return mapPaginatedResult(result, (order) =>
      ResponseOrderRowDto.fromEntity(order),
    );
  }

  /**
   * One of the caller's orders: a UUID is an id, anything else an
   * orderNumber (never UUID-shaped). Another user's order is not found.
   */
  async findMineOne(
    userId: string,
    idOrOrderNumber: string,
  ): Promise<ResponseOrderDetailDto> {
    const order = await this.orderRepository.findMineByIdOrNumber(
      userId,
      whereOf(idOrOrderNumber),
    );
    if (!order) throw this.orderNotFound();

    return ResponseOrderDetailDto.fromEntity(order);
  }

  /** Every order: the controller lets only an active admin through. */
  async findAll({
    page,
    limit,
    ...filters
  }: OrderQueryInput): Promise<PaginatedResult<ResponseOrderRowDto>> {
    const result = await this.orderRepository.findAll({ page, limit }, filters);

    return mapPaginatedResult(result, (order) =>
      ResponseOrderRowDto.fromEntity(order),
    );
  }

  /** Any order, as `findMineOne` reads one: the controller lets only an active admin through. */
  async findAnyOne(idOrOrderNumber: string): Promise<ResponseOrderDetailDto> {
    const order = await this.orderRepository.findAnyByIdOrNumber(
      whereOf(idOrOrderNumber),
    );
    if (!order) throw this.orderNotFound();

    const facts = statusFactsOf(order);
    return ResponseOrderDetailDto.fromEntity(order, {
      statuses: allowedStatusesOf(facts),
      shippingStatuses: allowedShippingStatusesOf(facts),
      refundableAmount:
        refundableCentsOf({
          status: order.status,
          payments: order.payments.getItems(),
        }) / 100,
    });
  }

  /**
   * Cancels one of the caller's PENDING or CONFIRMED orders that has not
   * shipped, in one transaction: releases each item's held stock (RELEASE),
   * fails the PENDING charges, queues the expiry of any open checkout session
   * and starts the refund of a PAID card or PayPal charge.
   */
  cancel(userId: string, idOrOrderNumber: string): Promise<ResponseOrderDto> {
    return this.orderRepository.transactionalWithOutbox(
      async (enqueueCheckoutExpire, enqueueRefund) => {
        const order = await this.orderRepository.lockMineForCancel(
          userId,
          whereOf(idOrOrderNumber),
        );
        if (!order) throw this.orderNotFound();
        this.assertCancellable(order);
        await this.cancelLocked(
          order,
          userId,
          enqueueCheckoutExpire,
          enqueueRefund,
          'full',
        );

        return ResponseOrderDto.fromEntity(order);
      },
    );
  }

  /**
   * Cancels the PENDING orders whose payment deadline passed more than
   * `ORDER_EXPIRY_GRACE_MS` ago, read `limit` at a time, each in its own
   * transaction with no actor and no refund: the cancel steps release its
   * stock, fail its PENDING charge and expire its checkout. An order that
   * changed before its lock is skipped; one that fails is logged, and the
   * next batch leaves both out, so they never hold back the rest. Returns
   * how many were cancelled.
   */
  async expireOverdue(limit: number): Promise<number> {
    const cutoff = new Date(Date.now() - ORDER_EXPIRY_GRACE_MS);
    const passed: string[] = [];
    let cancelled = 0;
    for (;;) {
      const ids = await this.orderRepository.withOwnContext(() =>
        this.orderRepository.findOverdueIds(cutoff, limit, [...passed]),
      );
      if (ids.length === 0) return cancelled;
      for (const id of ids) {
        if (await this.expireOne(id, cutoff)) cancelled += 1;
        else passed.push(id);
      }
    }
  }

  /** Cancels one overdue order if it still is under its lock; false if not or if it failed. */
  private async expireOne(id: string, cutoff: Date): Promise<boolean> {
    try {
      return await this.orderRepository.withOwnContext(() =>
        this.orderRepository.transactionalWithOutbox(
          async (enqueueCheckoutExpire, enqueueRefund) => {
            const order = await this.orderRepository.lockForStatusChange({
              id,
            });
            if (!order || !isOverdue(order, cutoff)) return false;
            await this.cancelLocked(
              order,
              null,
              enqueueCheckoutExpire,
              enqueueRefund,
              'none',
              EXPIRED_REASON,
            );
            return true;
          },
        ),
      );
    } catch (error) {
      this.logger.error(
        `Could not cancel overdue order ${id}`,
        error instanceof Error ? error.stack : String(error),
      );
      return false;
    }
  }

  /**
   * An admin moves any order's status along the allowed moves; CANCELLED
   * runs the cancel steps without a refund (its PAID charge stays PAID and
   * the admin refunds it in a separate step).
   */
  updateStatus(
    idOrOrderNumber: string,
    status: OrderStatus,
    actorId: ActorId,
  ): Promise<ResponseOrderDto> {
    return this.orderRepository.transactionalWithOutbox(
      async (enqueueCheckoutExpire, enqueueRefund) => {
        const order = await this.lockForStatusChange(idOrOrderNumber);
        const from = order.status as OrderStatus;
        const block = orderMoveBlockOf(statusFactsOf(order), status);
        if (block) throw this.orderMoveRefused(block, from, status);

        if (status === OrderStatus.CANCELLED) {
          await this.cancelLocked(
            order,
            actorId,
            enqueueCheckoutExpire,
            enqueueRefund,
            'none',
          );
        } else {
          order.status = status;
          await this.orderRepository.save(order, actorId);
        }

        return ResponseOrderDto.fromEntity(order);
      },
    );
  }

  /**
   * An admin moves any order's shipping status along the allowed moves; an
   * order with a refund line moves no further. DELIVERED completes the order;
   * RETURNED cancels it without a refund.
   */
  updateShippingStatus(
    idOrOrderNumber: string,
    shippingStatus: ShippingStatus,
    actorId: ActorId,
  ): Promise<ResponseOrderDto> {
    return this.orderRepository.transactionalWithOutbox(
      async (enqueueCheckoutExpire, enqueueRefund) => {
        const order = await this.lockForStatusChange(idOrOrderNumber);
        const from = order.shippingStatus as ShippingStatus;
        const block = shippingMoveBlockOf(statusFactsOf(order), shippingStatus);
        if (block) throw this.shippingMoveRefused(block, from, shippingStatus);
        order.shippingStatus = shippingStatus;

        if (shippingStatus === ShippingStatus.RETURNED) {
          await this.cancelLocked(
            order,
            actorId,
            enqueueCheckoutExpire,
            enqueueRefund,
            'none',
          );
        } else if (shippingStatus === ShippingStatus.DELIVERED) {
          await this.deliverLocked(order, actorId);
        } else {
          await this.orderRepository.save(order, actorId);
        }

        return ResponseOrderDto.fromEntity(order);
      },
    );
  }

  /**
   * An admin refunds part or all of a CANCELLED order's PAID online charge,
   * with a reason when it is less than was paid.
   */
  refund(
    idOrOrderNumber: string,
    amount: number,
    reason: string | undefined,
    actorId: ActorId,
  ): Promise<ResponsePaymentDto> {
    return this.orderRepository.transactionalWithOutbox(
      async (_enqueueCheckoutExpire, enqueueRefund) => {
        const order = await this.lockForStatusChange(idOrOrderNumber);
        const refund = await this.refundService.startLocked(
          order,
          amount,
          actorId,
          enqueueRefund,
          reason,
        );
        return ResponsePaymentDto.fromEntity(refund as Payment, {
          withRefundReason: true,
        });
      },
    );
  }

  /** An admin sends a FAILED refund again, as a new PENDING refund. */
  retryRefund(
    paymentId: string,
    actorId: ActorId,
  ): Promise<ResponsePaymentDto> {
    return this.orderRepository.transactionalWithOutbox(
      async (_enqueueCheckoutExpire, enqueueRefund) => {
        const order = await this.orderRepository.lockForPayment(paymentId);
        if (!order) throw this.paymentNotFound();
        const refund = await this.refundService.retryLocked(
          order,
          paymentId,
          actorId,
          enqueueRefund,
        );
        return ResponsePaymentDto.fromEntity(refund, {
          withRefundReason: true,
        });
      },
    );
  }

  place(userId: string, input: PlaceOrderInput): Promise<ResponseOrderDto> {
    return this.orderRepository.transactional(async () => {
      const cart = await this.cartService.lockForCheckout(userId);
      const lines = cart?.items.getItems() ?? [];
      if (!cart || lines.length === 0) {
        throw this.invalid({
          errCode: ERROR_CODES.ORDER.CART_EMPTY,
          field: 'cart',
          message: ERROR_MESSAGES.ORDER.CART_EMPTY,
          description: ERROR_DESCRIPTIONS.ORDER.CART_EMPTY,
        });
      }

      const method = await this.shippingMethodService.findForOrder(
        input.shippingMethodId,
      );
      if (!method) {
        throw this.invalid({
          errCode: ERROR_CODES.ORDER.SHIPPING_METHOD_UNAVAILABLE,
          field: 'shippingMethodId',
          message: ERROR_MESSAGES.ORDER.SHIPPING_METHOD_UNAVAILABLE,
          description: ERROR_DESCRIPTIONS.ORDER.SHIPPING_METHOD_UNAVAILABLE,
        });
      }

      this.throwIfAny(lines.map((line, index) => this.checkLine(line, index)));
      await this.reserveAll(lines, userId);

      const items = lines.map((line) => this.snapshotOf(line));
      const totals = orderTotalsOf(
        items.map((item) => ({
          unitPrice: Number(item.unitPrice),
          discountAmount: Number(item.discountAmount),
          quantity: item.quantity,
        })),
        Number(method.price),
      );
      const { shippingMethodId, paymentMethod, note, ...recipient } = input;

      const order = await this.orderRepository.create(
        {
          ...recipient,
          userId,
          shippingMethodId,
          orderNumber: await this.freeOrderNumber(),
          shippingMethodName: method.name,
          shippingFee: money(Number(method.price)),
          tax: money(totals.tax),
          totalAmount: money(totals.totalAmount),
          note: note ?? null,
          expiresAt: EXPIRING_METHODS.has(paymentMethod)
            ? new Date(
                Date.now() +
                  VALIDATION_RULES.ORDER.PAYMENT_EXPIRY_MINUTES * 60_000,
              )
            : null,
          items,
          payment: {
            method: paymentMethod,
            amount: money(totals.totalAmount),
          },
          movements: lines.map((line) => ({
            productVariantId: line.productVariant.id,
            quantity: line.quantity,
          })),
        },
        userId,
      );
      const { addressLine, ward, district, city, postalCode } = recipient;
      await this.userAddressService.saveFirstAsDefault(userId, {
        addressLine,
        ward,
        district,
        city,
        postalCode,
      });
      await this.userService.saveFirstPhone(userId, recipient.recipientPhone);
      await this.cartService.clearItems(cart.id);

      return ResponseOrderDto.fromEntity(order);
    });
  }

  private assertCancellable(order: Order): void {
    if (!SHOPPER_CANCELLABLE.has(order.status)) {
      throw new InvalidStateException({
        errCode: ERROR_CODES.ORDER.STATUS_NOT_ALLOWED,
        field: 'status',
        message: ERROR_MESSAGES.ORDER.NOT_CANCELLABLE(
          order.status.toLowerCase(),
        ),
        description: ERROR_DESCRIPTIONS.ORDER.NOT_CANCELLABLE,
      });
    }
    if ((order.shippingStatus as ShippingStatus) !== ShippingStatus.PENDING) {
      throw this.statusNotAllowed(
        'shippingStatus',
        ERROR_MESSAGES.ORDER.NOT_CANCELLABLE('shipped'),
        ERROR_DESCRIPTIONS.ORDER.NOT_CANCELLABLE_SHIPPED_SHOPPER,
      );
    }
    const charges = order.payments
      .getItems()
      .filter(
        (payment) => (payment.type as PaymentType) === PaymentType.CHARGE,
      );
    // A pending charge with a transaction id is money the gateway holds for review.
    if (
      charges.some(
        (payment) =>
          (payment.status as PaymentStatus) === PaymentStatus.PENDING &&
          payment.transactionId,
      )
    ) {
      throw new InvalidStateException({
        errCode: ERROR_CODES.ORDER.STATUS_NOT_ALLOWED,
        field: 'paymentStatus',
        message: ERROR_MESSAGES.ORDER.NOT_CANCELLABLE('under payment review'),
        description: ERROR_DESCRIPTIONS.ORDER.NOT_CANCELLABLE_PAYMENT_HELD,
      });
    }
  }

  private async lockForStatusChange(idOrOrderNumber: string): Promise<Order> {
    const order = await this.orderRepository.lockForStatusChange(
      whereOf(idOrOrderNumber),
    );
    if (!order) throw this.orderNotFound();

    return order;
  }

  /**
   * A locked order's cancel steps: releases each item's held stock (RELEASE),
   * fails the PENDING charges, cancels the order and queues the expiry of any
   * open checkout session. A PAID charge is left as it is; `'full'` (the
   * shopper's cancel) also refunds it in full, `'none'` (an admin cancel, a
   * return or an expiry) leaves the refund to the admin's separate step.
   * `failureReason` is written on each failed charge.
   */
  private async cancelLocked(
    order: Order,
    actorId: ActorId,
    enqueueCheckoutExpire: EnqueueCheckoutExpire,
    enqueueRefund: EnqueueRefund,
    refund: 'full' | 'none',
    failureReason: string = CANCELLED_REASON,
  ): Promise<void> {
    const items = [...order.items.getItems()].sort((a, b) =>
      a.productVariant.id.localeCompare(b.productVariant.id),
    );
    for (const item of items) {
      const released = await this.productVariantService.release(
        item.productVariant.id,
        item.quantity,
        actorId,
      );
      if (!released) {
        throw new Error(
          `Order ${order.id} holds no reservation of ${item.quantity} for variant ${item.productVariant.id}`,
        );
      }
    }

    const charges = order.payments
      .getItems()
      .filter(
        (payment) => (payment.type as PaymentType) === PaymentType.CHARGE,
      );
    for (const charge of charges) {
      if ((charge.status as PaymentStatus) === PaymentStatus.PENDING) {
        charge.status = PaymentStatus.FAILED;
        charge.failureReason = failureReason;
      }
    }
    order.status = OrderStatus.CANCELLED;
    order.expiresAt = null;
    await this.orderRepository.saveCancelled(order, actorId);

    for (const charge of charges) {
      if (charge.checkoutSessionId) {
        await enqueueCheckoutExpire({
          paymentId: charge.id,
          method: charge.method,
          checkoutSessionId: charge.checkoutSessionId,
        });
      }
    }
    if (refund === 'full') {
      await this.refundService.startLocked(
        order,
        'rest',
        actorId,
        enqueueRefund,
      );
    }
  }

  /**
   * Sells each item's held stock, marks a PENDING cash on delivery charge
   * PAID and completes the order, saved together.
   */
  private async deliverLocked(order: Order, actorId: ActorId): Promise<void> {
    const items = [...order.items.getItems()].sort((a, b) =>
      a.productVariant.id.localeCompare(b.productVariant.id),
    );
    for (const item of items) {
      const sold = await this.productVariantService.sell(
        item.productVariant.id,
        item.quantity,
        actorId,
      );
      if (!sold) {
        throw new Error(
          `Order ${order.id} holds no reservation of ${item.quantity} for variant ${item.productVariant.id}`,
        );
      }
    }

    for (const payment of order.payments.getItems()) {
      if (
        (payment.type as PaymentType) === PaymentType.CHARGE &&
        payment.method === PaymentMethod.COD &&
        (payment.status as PaymentStatus) === PaymentStatus.PENDING
      ) {
        payment.status = PaymentStatus.PAID;
        payment.completedAt = new Date();
      }
    }
    order.status = OrderStatus.COMPLETED;
    await this.orderRepository.saveDelivered(order, actorId);
  }

  private statusNotAllowed(
    field: 'status' | 'shippingStatus',
    message: string,
    description: string = ERROR_DESCRIPTIONS.ORDER.STATUS_NOT_ALLOWED,
  ): InvalidStateException {
    return new InvalidStateException({
      errCode: ERROR_CODES.ORDER.STATUS_NOT_ALLOWED,
      field,
      message,
      description,
    });
  }

  private orderMoveRefused(
    block: OrderMoveBlock,
    from: OrderStatus,
    to: OrderStatus,
  ): InvalidStateException {
    const { ORDER } = ERROR_MESSAGES;
    const refusals: Record<OrderMoveBlock, [string, string]> = {
      notAMove: [
        ORDER.STATUS_NOT_ALLOWED(from, to),
        ERROR_DESCRIPTIONS.ORDER.STATUS_NOT_ALLOWED,
      ],
      unpaidOnline: [
        ORDER.NOT_CONFIRMABLE_UNPAID,
        ERROR_DESCRIPTIONS.ORDER.NOT_CONFIRMABLE_UNPAID,
      ],
      shipped: [
        ORDER.NOT_CANCELLABLE('shipped'),
        ERROR_DESCRIPTIONS.ORDER.NOT_CANCELLABLE_SHIPPED,
      ],
      paymentHeld: [
        ORDER.NOT_CANCELLABLE('under payment review'),
        ERROR_DESCRIPTIONS.ORDER.PAYMENT_HELD_ADMIN,
      ],
    };
    return this.statusNotAllowed('status', ...refusals[block]);
  }

  private shippingMoveRefused(
    block: ShippingMoveBlock,
    from: ShippingStatus,
    to: ShippingStatus,
  ): InvalidStateException {
    const refusals: Record<ShippingMoveBlock, [string, string]> = {
      notAMove: [
        ERROR_MESSAGES.ORDER.SHIPPING_STATUS_NOT_ALLOWED(from, to),
        ERROR_DESCRIPTIONS.ORDER.STATUS_NOT_ALLOWED,
      ],
      refunded: [
        ERROR_MESSAGES.ORDER.SHIPPING_REFUNDED,
        ERROR_DESCRIPTIONS.ORDER.SHIPPING_REFUNDED,
      ],
      notConfirmed: [
        ERROR_MESSAGES.ORDER.SHIPPING_NEEDS_CONFIRMED,
        ERROR_DESCRIPTIONS.ORDER.SHIPPING_NEEDS_CONFIRMED,
      ],
      paymentHeld: [
        ERROR_MESSAGES.ORDER.NOT_CANCELLABLE('under payment review'),
        ERROR_DESCRIPTIONS.ORDER.PAYMENT_HELD_ADMIN,
      ],
    };
    return this.statusNotAllowed('shippingStatus', ...refusals[block]);
  }

  private paymentNotFound(): ItemNotFoundException {
    return new ItemNotFoundException({
      errCode: ERROR_CODES.PAYMENT.NOT_FOUND,
      field: 'id',
      message: ERROR_MESSAGES.PAYMENT.NOT_FOUND,
      description: ERROR_DESCRIPTIONS.PAYMENT.NOT_FOUND,
    });
  }

  private orderNotFound(): ItemNotFoundException {
    return new ItemNotFoundException({
      errCode: ERROR_CODES.ORDER.NOT_FOUND,
      field: 'idOrOrderNumber',
      message: ERROR_MESSAGES.ORDER.NOT_FOUND,
      description: ERROR_DESCRIPTIONS.ORDER.NOT_FOUND,
    });
  }

  private checkLine(line: CartItem, index: number): ErrorDetailDto | null {
    const variant = line.productVariant;
    if (!isPurchasable(variant) || !primaryImageOf(variant)) {
      return {
        errCode: ERROR_CODES.ORDER.ITEM_UNAVAILABLE,
        field: `items.${index}.productVariantId`,
        message: ERROR_MESSAGES.ORDER.ITEM_UNAVAILABLE,
        description: ERROR_DESCRIPTIONS.ORDER.ITEM_UNAVAILABLE,
      };
    }
    const available = availableQuantityOf(variant);
    return line.quantity > available
      ? this.outOfStock(index, variant.sku, available)
      : null;
  }

  private async reserveAll(lines: CartItem[], actorId: string): Promise<void> {
    const ordered = lines
      .map((line, index) => ({ line, index }))
      .sort((a, b) =>
        a.line.productVariant.id.localeCompare(b.line.productVariant.id),
      );
    const failures: { index: number; error: ErrorDetailDto }[] = [];
    for (const { line, index } of ordered) {
      const reserved = await this.productVariantService.reserve(
        line.productVariant.id,
        line.quantity,
        actorId,
      );
      if (!reserved) {
        const current = await this.productVariantService.reload(
          line.productVariant,
        );
        const available = current ? availableQuantityOf(current) : 0;
        failures.push({
          index,
          error: this.outOfStock(
            index,
            line.productVariant.sku,
            Math.min(available, line.quantity - 1),
          ),
        });
      }
    }
    this.throwIfAny(
      failures.sort((a, b) => a.index - b.index).map(({ error }) => error),
    );
  }

  private snapshotOf(line: CartItem): CreateOrderData['items'][number] {
    const variant = line.productVariant;
    const pricing = pricingOf(variant);
    return {
      productVariantId: variant.id,
      productName: variant.product.name,
      productImage: primaryImageOf(variant) ?? '',
      variantName: variantNameFrom(variant.size, variant.unit),
      unitPrice: money(pricing.price),
      discountAmount: money(pricing.price - pricing.salePrice),
      quantity: line.quantity,
    };
  }

  private async freeOrderNumber(): Promise<string> {
    for (let attempt = 0; attempt < ORDER_NUMBER_ATTEMPTS; attempt++) {
      const orderNumber = generateOrderNumber();
      if (!(await this.orderRepository.existsByNumber(orderNumber))) {
        return orderNumber;
      }
    }
    throw new Error('No free order number after several attempts');
  }

  private outOfStock(
    index: number,
    sku: string,
    available: number,
  ): ErrorDetailDto {
    return {
      errCode: ERROR_CODES.ORDER.OUT_OF_STOCK,
      field: `items.${index}.productVariantId`,
      message: ERROR_MESSAGES.ORDER.OUT_OF_STOCK(available, sku),
      description: ERROR_DESCRIPTIONS.ORDER.OUT_OF_STOCK,
    };
  }

  private throwIfAny(errors: (ErrorDetailDto | null)[]): void {
    const found = errors.filter((error): error is ErrorDetailDto => !!error);
    if (found.length > 0) throw new ValidationException(found);
  }

  private invalid(error: ErrorDetailDto): ValidationException {
    return new ValidationException([error]);
  }
}
