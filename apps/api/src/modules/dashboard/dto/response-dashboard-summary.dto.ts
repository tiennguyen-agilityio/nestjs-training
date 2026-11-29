import { ApiProperty } from '@nestjs/swagger';
import { VALIDATION_RULES } from '@repo/constants';
import type { DashboardSummaryRow } from '../repositories/dashboard.repository.js';

/** The admin Overview KPIs. */
export class ResponseDashboardSummaryDto {
  @ApiProperty({ description: 'Orders with status PENDING.' })
  pendingOrderCount!: number;

  @ApiProperty({
    description:
      'PENDING orders paid online (not COD) whose payment status is UNPAID, PENDING or FAILED.',
  })
  awaitingPaymentCount!: number;

  @ApiProperty({
    description: 'PAID charges minus PAID refunds, in USD.',
    example: 120.5,
  })
  paidRevenue!: number;

  @ApiProperty({
    description: 'Orders with a PAID charge, refunded ones included.',
  })
  paidOrderCount!: number;

  @ApiProperty({ description: 'ACTIVE products that are not deleted.' })
  activeProductCount!: number;

  @ApiProperty({ description: 'Every product, deleted ones included.' })
  productCount!: number;

  @ApiProperty({
    description:
      'Non-deleted variants of non-deleted products whose available quantity (stock − reserved) is at or under lowStockThreshold.',
  })
  lowStockCount!: number;

  @ApiProperty({ example: VALIDATION_RULES.INVENTORY.LOW_STOCK_THRESHOLD })
  lowStockThreshold!: number;

  static fromEntity(row: DashboardSummaryRow): ResponseDashboardSummaryDto {
    const dto = new ResponseDashboardSummaryDto();
    dto.pendingOrderCount = row.pendingOrderCount;
    dto.awaitingPaymentCount = row.awaitingPaymentCount;
    dto.paidRevenue = Number(row.paidRevenue);
    dto.paidOrderCount = row.paidOrderCount;
    dto.activeProductCount = row.activeProductCount;
    dto.productCount = row.productCount;
    dto.lowStockCount = row.lowStockCount;
    dto.lowStockThreshold = VALIDATION_RULES.INVENTORY.LOW_STOCK_THRESHOLD;
    return dto;
  }
}
