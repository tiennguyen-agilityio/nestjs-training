import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DashboardService } from '../services/dashboard.service.js';
import { ResponseDashboardSummaryDto } from '../dto/response-dashboard-summary.dto.js';
import { AdminOnly } from '../../../common/decorators/admin-only.decorator.js';
import { ApiDataResponse } from '../../../common/decorators/api-response.decorator.js';

@ApiTags('dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  @AdminOnly()
  @ApiOperation({
    summary: 'Dashboard KPIs (admin only)',
    description:
      'Pending and awaiting-payment orders, paid revenue (PAID charges minus PAID refunds) and paid orders, active and total products, and low-stock variants (available quantity at or under `lowStockThreshold`).',
  })
  @ApiDataResponse(HttpStatus.OK, ResponseDashboardSummaryDto)
  getSummary(): Promise<ResponseDashboardSummaryDto> {
    return this.dashboardService.getSummary();
  }
}
