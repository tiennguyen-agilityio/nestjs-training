import { VALIDATION_RULES } from '@repo/constants';
import { ResponseDashboardSummaryDto } from './response-dashboard-summary.dto.js';
import type { DashboardSummaryRow } from '../repositories/dashboard.repository.js';

describe('ResponseDashboardSummaryDto', () => {
  const row: DashboardSummaryRow = {
    pendingOrderCount: 3,
    awaitingPaymentCount: 1,
    paidRevenue: '120.50',
    paidOrderCount: 2,
    activeProductCount: 4,
    productCount: 6,
    lowStockCount: 2,
  };

  it('fromEntity copies every count', () => {
    const dto = ResponseDashboardSummaryDto.fromEntity(row);

    expect(dto).toMatchObject({
      pendingOrderCount: 3,
      awaitingPaymentCount: 1,
      paidOrderCount: 2,
      activeProductCount: 4,
      productCount: 6,
      lowStockCount: 2,
    });
  });

  it('fromEntity turns the revenue string into a number', () => {
    const dto = ResponseDashboardSummaryDto.fromEntity(row);

    expect(typeof dto.paidRevenue).toBe('number');
    expect(dto.paidRevenue).toBe(120.5);
  });

  it('fromEntity sets lowStockThreshold from VALIDATION_RULES', () => {
    const dto = ResponseDashboardSummaryDto.fromEntity(row);

    expect(dto.lowStockThreshold).toBe(
      VALIDATION_RULES.INVENTORY.LOW_STOCK_THRESHOLD,
    );
    expect(dto.lowStockThreshold).toBe(5);
  });

  it('fromEntity maps a zero row', () => {
    const dto = ResponseDashboardSummaryDto.fromEntity({
      pendingOrderCount: 0,
      awaitingPaymentCount: 0,
      paidRevenue: '0',
      paidOrderCount: 0,
      activeProductCount: 0,
      productCount: 0,
      lowStockCount: 0,
    });

    expect(dto).toEqual({
      pendingOrderCount: 0,
      awaitingPaymentCount: 0,
      paidRevenue: 0,
      paidOrderCount: 0,
      activeProductCount: 0,
      productCount: 0,
      lowStockCount: 0,
      lowStockThreshold: 5,
    });
  });
});
