import { Test, TestingModule } from '@nestjs/testing';
import type { Mock } from 'vitest';
import { DashboardService } from './dashboard.service.js';
import {
  DashboardRepository,
  type DashboardSummaryRow,
} from '../repositories/dashboard.repository.js';
import { ResponseDashboardSummaryDto } from '../dto/response-dashboard-summary.dto.js';

describe('DashboardService', () => {
  let service: DashboardService;
  let dashboardRepository: Record<'summary', Mock>;
  const row: DashboardSummaryRow = {
    pendingOrderCount: 3,
    awaitingPaymentCount: 1,
    paidRevenue: '120.50',
    paidOrderCount: 2,
    activeProductCount: 4,
    productCount: 6,
    lowStockCount: 2,
  };

  beforeEach(async () => {
    dashboardRepository = { summary: vi.fn().mockResolvedValue(row) };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: DashboardRepository, useValue: dashboardRepository },
      ],
    }).compile();
    service = module.get(DashboardService);
  });

  it('getSummary returns the repository row as ResponseDashboardSummaryDto', async () => {
    const result = await service.getSummary();

    expect(result).toBeInstanceOf(ResponseDashboardSummaryDto);
    expect(result).toEqual(ResponseDashboardSummaryDto.fromEntity(row));
    expect(dashboardRepository.summary).toHaveBeenCalledTimes(1);
  });
});
