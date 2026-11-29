/** `GET /dashboard/summary`: the admin Overview KPIs. */
export interface DashboardSummary {
  pendingOrderCount: number
  /** PENDING orders paid online (not COD) whose payment is not settled. */
  awaitingPaymentCount: number
  /** PAID charges minus PAID refunds, in USD. */
  paidRevenue: number
  paidOrderCount: number
  activeProductCount: number
  /** Every product, deleted ones included. */
  productCount: number
  lowStockCount: number
  lowStockThreshold: number
}
