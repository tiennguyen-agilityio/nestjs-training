import { Test, TestingModule } from '@nestjs/testing';
import type { Mock } from 'vitest';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from '../services/dashboard.service.js';
import type { ResponseDashboardSummaryDto } from '../dto/response-dashboard-summary.dto.js';

describe('DashboardController', () => {
  let controller: DashboardController;
  let dashboardService: Record<'getSummary', Mock>;
  const summary = {
    pendingOrderCount: 3,
    lowStockThreshold: 5,
  } as ResponseDashboardSummaryDto;

  beforeEach(async () => {
    dashboardService = { getSummary: vi.fn().mockResolvedValue(summary) };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DashboardController],
      providers: [{ provide: DashboardService, useValue: dashboardService }],
    }).compile();
    controller = module.get(DashboardController);
  });

  it('getSummary returns the service summary', async () => {
    await expect(controller.getSummary()).resolves.toBe(summary);
    expect(dashboardService.getSummary).toHaveBeenCalledTimes(1);
  });
});
