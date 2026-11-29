import { Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { OrderService } from '../services/order.service.js';

export const ORDER_EXPIRY_INTERVAL_MS = 60_000;
const EXPIRY_BATCH = 100;

/**
 * Cancels the online orders whose payment window has passed, so their held
 * stock goes back on sale: nothing else does (Stripe's session expiry only
 * fails the payment, and PayPal sends no such event).
 */
@Injectable()
export class OrderExpiryJob {
  constructor(private readonly orderService: OrderService) {}

  @Interval(ORDER_EXPIRY_INTERVAL_MS)
  async expire(): Promise<void> {
    await this.orderService.expireOverdue(EXPIRY_BATCH);
  }
}
