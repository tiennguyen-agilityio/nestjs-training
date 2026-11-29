import { Injectable } from '@nestjs/common';
import { DashboardRepository } from '../repositories/dashboard.repository.js';
import { ResponseDashboardSummaryDto } from '../dto/response-dashboard-summary.dto.js';

@Injectable()
export class DashboardService {
  constructor(private readonly dashboardRepository: DashboardRepository) {}

  async getSummary(): Promise<ResponseDashboardSummaryDto> {
    return ResponseDashboardSummaryDto.fromEntity(
      await this.dashboardRepository.summary(),
    );
  }
}
