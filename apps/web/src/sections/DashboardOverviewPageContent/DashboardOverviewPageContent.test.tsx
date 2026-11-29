import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useAuth } from '@clerk/nextjs'
import {
  OrderPaymentStatus,
  OrderStatus,
  PaymentMethod,
  ProductStatus,
  ShippingStatus,
  StockLevel,
} from '@repo/constants'

import DashboardOverviewPageContent from '@/sections/DashboardOverviewPageContent'
import { API_FALLBACK_ERRORS } from '@/constants/messages'
import {
  ROUTES,
  dashboardInventoryHistoryPath,
  dashboardOrderPath,
} from '@/constants/routes'
import { useDashboardSummary } from '@/hooks/useDashboard'
import { useInventory } from '@/hooks/useInventory'
import { useOrders } from '@/hooks/useOrder'
import type { DashboardSummary } from '@/types/dashboard'
import type { InventoryItem } from '@/types/inventory'
import type { OrderSummary } from '@/types/order'

jest.mock('next/navigation', () => ({ usePathname: () => '/dashboard' }))
jest.mock('@clerk/nextjs', () => ({ useAuth: jest.fn() }))
jest.mock('@/hooks/useDashboard', () => ({ useDashboardSummary: jest.fn() }))
jest.mock('@/hooks/useOrder', () => ({ useOrders: jest.fn() }))
jest.mock('@/hooks/useInventory', () => ({ useInventory: jest.fn() }))

const summary: DashboardSummary = {
  pendingOrderCount: 4,
  awaitingPaymentCount: 3,
  paidRevenue: 1234.5,
  paidOrderCount: 9,
  activeProductCount: 12,
  productCount: 20,
  lowStockCount: 6,
  lowStockThreshold: 5,
}

const order = (n: number, overrides: Partial<OrderSummary> = {}) => ({
  id: `o-${n}`,
  orderNumber: `ORD-${n}`,
  userId: 'u-1',
  customer: {
    firstName: 'Ana',
    lastName: 'Lee',
    email: 'ana@x.test',
    avatarUrl: null,
  },
  status: OrderStatus.PENDING,
  shippingStatus: ShippingStatus.PENDING,
  paymentStatus: OrderPaymentStatus.UNPAID,
  paymentMethod: PaymentMethod.CARD,
  itemCount: 1,
  totalAmount: 42,
  createdAt: '2026-11-20T10:00:00.000Z',
  ...overrides,
})

const variant = (n: number, available: number) =>
  ({
    id: `v-${n}`,
    sku: `SKU-${n}`,
    name: '250g',
    stockQuantity: available,
    reservedQuantity: 0,
    availableQuantity: available,
    stockLevel: available <= 0 ? StockLevel.OUT : StockLevel.LOW,
    product: {
      id: `p-${n}`,
      name: `Kenya ${n}`,
      slug: `kenya-${n}`,
      status: ProductStatus.ACTIVE,
      primaryImageUrl: null,
    },
  }) as InventoryItem

const listState = {
  isLoading: false,
  isFetching: false,
  isError: false,
  errorMessage: null,
  refetch: jest.fn(),
}

const meta = (totalCount: number) => ({
  limit: 5,
  currentPage: 1,
  pageCount: 1,
  totalCount,
})

const mockSummary = (overrides = {}) =>
  jest
    .mocked(useDashboardSummary)
    .mockReturnValue({ summary, ...listState, ...overrides })

const mockOrders = (orders: OrderSummary[], totalCount = orders.length) =>
  jest
    .mocked(useOrders)
    .mockReturnValue({ orders, meta: meta(totalCount), ...listState })

const mockInventory = (items: InventoryItem[], totalCount = items.length) =>
  jest
    .mocked(useInventory)
    .mockReturnValue({ items, meta: meta(totalCount), ...listState })

const panel = (name: string) => screen.getByRole('region', { name })

describe('DashboardOverviewPageContent', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest
      .mocked(useAuth)
      .mockReturnValue({ isLoaded: true } as ReturnType<typeof useAuth>)
    mockSummary()
    mockOrders([order(1)])
    mockInventory([variant(1, 0)])
  })

  it('DashboardOverviewPageContent shows the Overview breadcrumb, title and subtitle', () => {
    render(<DashboardOverviewPageContent />)

    const breadcrumb = within(
      screen.getByRole('navigation', { name: /breadcrumb/i }),
    )
    expect(breadcrumb.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(breadcrumb.getAllByRole('link')).toHaveLength(1)
    expect(
      screen.getByRole('heading', { level: 1, name: 'Overview' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('What needs attention in the shop today.'),
    ).toBeInTheDocument()
  })

  it('DashboardOverviewPageContent shows the four KPI tiles from the summary, Pending orders as the accent tile', () => {
    const { container } = render(<DashboardOverviewPageContent />)

    const tiles = [
      ...container.querySelectorAll('[data-slot="stats-card"]'),
    ] as HTMLElement[]
    expect(tiles).toHaveLength(4)
    const [pending, revenue, onSale, lowStock] = tiles.map((tile) =>
      within(tile),
    )
    pending?.getByText('Pending orders')
    pending?.getByText('4')
    pending?.getByText('3 awaiting payment')
    revenue?.getByText('Paid revenue')
    revenue?.getByText('$1,234.50')
    revenue?.getByText('9 paid orders, refunds taken off')
    onSale?.getByText('Products on sale')
    onSale?.getByText('12')
    onSale?.getByText('of 20 in the catalog')
    lowStock?.getByText('Low stock')
    lowStock?.getByText('6')
    lowStock?.getByText('variants with 5 or fewer available')
    expect(tiles[0]).toHaveClass('bg-primary')
    expect(tiles[1]).not.toHaveClass('bg-primary')
  })

  it('DashboardOverviewPageContent shortens tile values from 1,000 up', () => {
    mockSummary({
      summary: {
        ...summary,
        pendingOrderCount: 1200,
        paidRevenue: 12345.67,
        activeProductCount: 10000,
        lowStockCount: 1000000,
      },
    })

    const { container } = render(<DashboardOverviewPageContent />)

    const [pending, revenue, onSale, lowStock] = [
      ...container.querySelectorAll('[data-slot="stats-card"]'),
    ] as HTMLElement[]
    expect(within(pending).getByTitle('1,200')).toHaveTextContent('1.2K')
    expect(within(revenue).getByTitle('$12,345.67')).toHaveTextContent('$12.3K')
    expect(within(onSale).getByTitle('10,000')).toHaveTextContent('10K')
    expect(within(lowStock).getByTitle('1,000,000')).toHaveTextContent('1M')
  })

  it('DashboardOverviewPageContent shows $0.00 when nothing is paid yet', () => {
    mockSummary({ summary: { ...summary, paidRevenue: 0 } })

    render(<DashboardOverviewPageContent />)

    expect(screen.getByText('$0.00')).toBeInTheDocument()
  })

  it('DashboardOverviewPageContent lists the 5 newest pending orders linking to their detail', () => {
    mockOrders([order(1), order(2, { paymentMethod: null })])

    render(<DashboardOverviewPageContent />)

    expect(useOrders).toHaveBeenCalledWith({
      status: OrderStatus.PENDING,
      limit: 5,
    })
    const orders = within(panel('Pending orders'))
    const first = orders.getByRole('link', { name: /ORD-1/ })
    expect(first).toHaveAttribute('href', dashboardOrderPath('ORD-1'))
    expect(first).toHaveTextContent('Ana Lee')
    expect(first).toHaveTextContent('Nov 20, 2026 · Card (Stripe) · Unpaid')
    expect(first).toHaveTextContent('$42.00')
    const noCharge = orders.getByRole('link', { name: /ORD-2/ })
    expect(noCharge).toHaveTextContent('Nov 20, 2026 · Unpaid')
    expect(noCharge).not.toHaveTextContent(/null|undefined/)
    expect(orders.getByRole('link', { name: 'All orders' })).toHaveAttribute(
      'href',
      ROUTES.DASHBOARD_ORDERS,
    )
  })

  it('DashboardOverviewPageContent shows "+N more in Orders" and "Nothing pending."', () => {
    const five = [1, 2, 3, 4, 5].map((n) => order(n))
    mockOrders(five, 7)
    const { rerender } = render(<DashboardOverviewPageContent />)
    expect(
      within(panel('Pending orders')).getByText('+2 more in Orders'),
    ).toBeInTheDocument()

    mockOrders(five, 5)
    rerender(<DashboardOverviewPageContent />)
    expect(
      within(panel('Pending orders')).queryByText(/more in Orders/),
    ).not.toBeInTheDocument()

    mockOrders([])
    rerender(<DashboardOverviewPageContent />)
    expect(
      within(panel('Pending orders')).getByText('Nothing pending.'),
    ).toBeInTheDocument()
  })

  it('DashboardOverviewPageContent lists low-stock variants linking to their history, with Out of stock or n left', () => {
    mockInventory([variant(1, 0), variant(2, 1)])

    render(<DashboardOverviewPageContent />)

    expect(useInventory).toHaveBeenCalledWith({ lowStock: true, limit: 5 })
    const stock = within(panel('Low stock'))
    const out = stock.getByRole('link', { name: /Kenya 1/ })
    expect(out).toHaveAttribute('href', dashboardInventoryHistoryPath('v-1'))
    expect(out).toHaveTextContent('SKU-1')
    expect(out).toHaveTextContent('Out of stock')
    expect(stock.getByRole('link', { name: /Kenya 2/ })).toHaveTextContent(
      '1 left',
    )
    expect(stock.getByRole('link', { name: 'Inventory' })).toHaveAttribute(
      'href',
      ROUTES.DASHBOARD_INVENTORY,
    )
  })

  it('DashboardOverviewPageContent shows Out of stock for a variant reserved beyond its stock', () => {
    mockInventory([variant(1, -2)])

    render(<DashboardOverviewPageContent />)

    const row = within(panel('Low stock')).getByRole('link', {
      name: /Kenya 1/,
    })
    expect(row).toHaveTextContent('Out of stock')
    expect(row).not.toHaveTextContent('left')
  })

  it('DashboardOverviewPageContent shows a loading state in each block while it loads', () => {
    mockSummary({ summary: null, isLoading: true })
    jest.mocked(useOrders).mockReturnValue({
      orders: [],
      meta: null,
      ...listState,
      isLoading: true,
    })
    mockInventory([])

    const { rerender } = render(<DashboardOverviewPageContent />)

    expect(screen.getAllByRole('status')).toHaveLength(2)
    expect(
      within(panel('Pending orders')).getByRole('status'),
    ).toBeInTheDocument()
    expect(
      within(panel('Low stock')).getByText('Stock is healthy.'),
    ).toBeInTheDocument()

    // Clerk still loading: the disabled inventory query must not read as empty.
    jest
      .mocked(useAuth)
      .mockReturnValue({ isLoaded: false } as ReturnType<typeof useAuth>)
    rerender(<DashboardOverviewPageContent />)
    expect(within(panel('Low stock')).getByRole('status')).toBeInTheDocument()
    expect(
      within(panel('Low stock')).queryByText('Stock is healthy.'),
    ).not.toBeInTheDocument()
  })

  it('DashboardOverviewPageContent shows "+N more in Inventory" and "Stock is healthy."', () => {
    mockInventory(
      [1, 2, 3, 4, 5].map((n) => variant(n, 2)),
      6,
    )
    const { rerender } = render(<DashboardOverviewPageContent />)
    expect(
      within(panel('Low stock')).getByText('+1 more in Inventory'),
    ).toBeInTheDocument()

    mockInventory([])
    rerender(<DashboardOverviewPageContent />)
    expect(
      within(panel('Low stock')).getByText('Stock is healthy.'),
    ).toBeInTheDocument()
  })

  it("DashboardOverviewPageContent shows a failed block's error with Retry and keeps the other blocks", async () => {
    const user = userEvent.setup()
    const refetch = jest.fn()
    mockSummary({
      summary: null,
      isError: true,
      errorMessage: API_FALLBACK_ERRORS.DASHBOARD_SUMMARY_LOAD,
      refetch,
    })

    const { container } = render(<DashboardOverviewPageContent />)

    expect(
      screen.getByText(API_FALLBACK_ERRORS.DASHBOARD_SUMMARY_LOAD),
    ).toBeInTheDocument()
    expect(container.querySelectorAll('[data-slot="stats-card"]')).toHaveLength(
      0,
    )
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(refetch).toHaveBeenCalled()
    expect(
      within(panel('Pending orders')).getByRole('link', { name: /ORD-1/ }),
    ).toBeInTheDocument()
    expect(
      within(panel('Low stock')).getByRole('link', { name: /Kenya 1/ }),
    ).toBeInTheDocument()
  })
})
