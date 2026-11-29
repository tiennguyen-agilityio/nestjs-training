'use client'

import { useId, type ReactNode } from 'react'
import Link from 'next/link'
import { useAuth } from '@clerk/nextjs'
import { ArrowRight, ClipboardClock } from 'lucide-react'
import { OrderStatus, StockLevel } from '@repo/constants'

import ListBody from '@/components/ListBody'
import PageHeader from '@/components/PageHeader'
import StatsCards, { type StatCardItem } from '@/components/StatsCards'
import { Badge } from '@/components/ui/badge'
import { PAYMENT_METHOD_LABELS } from '@/constants/order'
import {
  ROUTES,
  dashboardInventoryHistoryPath,
  dashboardOrderPath,
} from '@/constants/routes'
import { useDashboardSummary } from '@/hooks/useDashboard'
import { useInventory } from '@/hooks/useInventory'
import { useOrders } from '@/hooks/useOrder'
import type { ResponseMeta } from '@/types/api'
import type { DashboardSummary } from '@/types/dashboard'
import type { InventoryItem } from '@/types/inventory'
import type { OrderSummary } from '@/types/order'
import {
  formatCompactNumber,
  formatCompactPrice,
  formatPrice,
} from '@/utils/common'
import {
  formatOrderCustomerName,
  formatOrderListDate,
  getPaymentStatusPresentation,
} from '@/utils/order'
import type { QueryResultState } from '@/utils/query'
import { cn } from '@/utils/styles'

/** Rows each Overview panel shows; the rest are counted in its footer. */
const PANEL_ROWS = 5

export type DashboardOverviewPageContentProps = Record<string, never>

/** A tile count: shortened from 1,000 up, the exact number kept for hover. */
const countValue = (count: number) => ({
  value: formatCompactNumber(count),
  valueLabel: count.toLocaleString('en-US'),
})

const summaryTiles = (summary: DashboardSummary): StatCardItem[] => [
  {
    id: 'pending-orders',
    label: 'Pending orders',
    ...countValue(summary.pendingOrderCount),
    footnote: `${summary.awaitingPaymentCount} awaiting payment`,
    variant: 'accent',
    icon: ClipboardClock,
  },
  {
    id: 'paid-revenue',
    label: 'Paid revenue',
    value: formatCompactPrice(summary.paidRevenue),
    valueLabel: formatPrice(summary.paidRevenue),
    footnote: `${summary.paidOrderCount} paid orders, refunds taken off`,
  },
  {
    id: 'products-on-sale',
    label: 'Products on sale',
    ...countValue(summary.activeProductCount),
    footnote: `of ${summary.productCount} in the catalog`,
  },
  {
    id: 'low-stock',
    label: 'Low stock',
    ...countValue(summary.lowStockCount),
    footnote: `variants with ${summary.lowStockThreshold} or fewer available`,
  },
]

/** How many rows the list has beyond the ones shown. */
const moreCount = (meta: ResponseMeta | null, shown: number): number =>
  Math.max(0, (meta?.totalCount ?? shown) - shown)

const ROW_LINK_CLASS =
  'flex items-center gap-4 rounded-2xl px-3 py-3 transition-colors hover:bg-surface-container focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none'

interface OverviewPanelProps extends QueryResultState {
  title: string
  linkLabel: string
  linkHref: string
  rowCount: number
  more: number
  moreLabel: string
  emptyText: string
  children: ReactNode
}

const OverviewPanel = ({
  title,
  linkLabel,
  linkHref,
  rowCount,
  more,
  moreLabel,
  emptyText,
  children,
  isLoading,
  isFetching,
  isError,
  errorMessage,
  refetch,
}: OverviewPanelProps) => {
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className="overflow-hidden rounded-3xl border border-outline-variant/40 bg-card"
    >
      <div className="flex items-center justify-between gap-4 border-b border-outline-variant/30 px-6 py-4">
        <h2
          id={headingId}
          className="font-headline text-xl font-semibold text-on-surface"
        >
          {title}
        </h2>
        <Link
          href={linkHref}
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          {linkLabel}
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      <ListBody
        isLoading={isLoading}
        isError={isError}
        errorMessage={errorMessage}
        isFetching={isFetching}
        onRetry={() => void refetch()}
      >
        {rowCount === 0 ? (
          <p className="px-6 py-12 text-center text-on-surface-variant">
            {emptyText}
          </p>
        ) : (
          <div className="p-3">
            <ul className="flex flex-col">{children}</ul>
            {more > 0 && (
              <p className="px-3 pt-2 pb-1 text-sm text-on-surface-variant">
                +{more} {moreLabel}
              </p>
            )}
          </div>
        )}
      </ListBody>
    </section>
  )
}

const PendingOrderRow = ({ order }: { order: OrderSummary }) => {
  const details = [
    formatOrderListDate(order.createdAt),
    order.paymentMethod ? PAYMENT_METHOD_LABELS[order.paymentMethod] : null,
    getPaymentStatusPresentation(order.paymentStatus).label,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <li>
      <Link
        href={dashboardOrderPath(order.orderNumber)}
        className={ROW_LINK_CLASS}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-on-surface">
            <span className="font-mono text-sm">{order.orderNumber}</span>
            {' · '}
            <span className="font-semibold">
              {formatOrderCustomerName(order)}
            </span>
          </span>
          <span className="block truncate text-xs text-on-surface-variant">
            {details}
          </span>
        </span>
        <span className="shrink-0 font-semibold text-on-surface tabular-nums">
          {formatPrice(order.totalAmount)}
        </span>
      </Link>
    </li>
  )
}

const LowStockRow = ({ item }: { item: InventoryItem }) => {
  // `stockLevel` is OUT at 0 or below (stock under the reserved amount).
  const isOut = item.stockLevel === StockLevel.OUT

  return (
    <li>
      <Link
        href={dashboardInventoryHistoryPath(item.id)}
        className={ROW_LINK_CLASS}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-on-surface">
            {item.product.name}
          </span>
          <span className="block truncate font-mono text-xs text-on-surface-variant">
            {item.sku}
          </span>
        </span>
        <Badge
          className={cn(
            'shrink-0 border-transparent',
            isOut ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700',
          )}
        >
          {isOut ? 'Out of stock' : `${item.availableQuantity} left`}
        </Badge>
      </Link>
    </li>
  )
}

export default function DashboardOverviewPageContent() {
  const { summary, ...summaryState } = useDashboardSummary()
  const {
    orders,
    meta: ordersMeta,
    ...ordersState
  } = useOrders({
    status: OrderStatus.PENDING,
    limit: PANEL_ROWS,
  })
  const {
    items,
    meta: inventoryMeta,
    ...inventoryState
  } = useInventory({ lowStock: true, limit: PANEL_ROWS })
  // Until Clerk loads, the list queries wait (disabled) and report no loading.
  const { isLoaded } = useAuth()

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        // The dashboard home: a "Dashboard" item would be this same page.
        breadcrumbItems={[{ label: 'Overview', href: ROUTES.DASHBOARD }]}
        title="Overview"
        description="What needs attention in the shop today."
      />

      <ListBody
        isLoading={summaryState.isLoading}
        isError={summaryState.isError}
        errorMessage={summaryState.errorMessage}
        isFetching={summaryState.isFetching}
        onRetry={() => void summaryState.refetch()}
      >
        {summary && <StatsCards items={summaryTiles(summary)} />}
      </ListBody>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <OverviewPanel
          title="Pending orders"
          linkLabel="All orders"
          linkHref={ROUTES.DASHBOARD_ORDERS}
          rowCount={orders.length}
          more={moreCount(ordersMeta, orders.length)}
          moreLabel="more in Orders"
          emptyText="Nothing pending."
          {...ordersState}
          isLoading={ordersState.isLoading || !isLoaded}
        >
          {orders.map((order) => (
            <PendingOrderRow key={order.id} order={order} />
          ))}
        </OverviewPanel>

        <OverviewPanel
          title="Low stock"
          linkLabel="Inventory"
          linkHref={ROUTES.DASHBOARD_INVENTORY}
          rowCount={items.length}
          more={moreCount(inventoryMeta, items.length)}
          moreLabel="more in Inventory"
          emptyText="Stock is healthy."
          {...inventoryState}
          isLoading={inventoryState.isLoading || !isLoaded}
        >
          {items.map((item) => (
            <LowStockRow key={item.id} item={item} />
          ))}
        </OverviewPanel>
      </div>
    </div>
  )
}
