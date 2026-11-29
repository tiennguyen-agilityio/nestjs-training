import type { OrderService } from '../services/order.service.js';
import { OrderExpiryJob } from './order-expiry.job.js';

describe('OrderExpiryJob', () => {
  it('OrderExpiryJob expires up to 100 overdue orders', async () => {
    const orderService = { expireOverdue: vi.fn().mockResolvedValue(0) };
    const job = new OrderExpiryJob(orderService as unknown as OrderService);

    await job.expire();

    expect(orderService.expireOverdue).toHaveBeenCalledWith(100);
  });
});
