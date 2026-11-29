import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAuth } from '@clerk/nextjs'

import { dashboardQueryKeys, useDashboardSummary } from '@/hooks/useDashboard'
import { fetchDashboardSummary } from '@/services/dashboard'
import type { DashboardSummary } from '@/types/dashboard'

jest.mock('@clerk/nextjs', () => ({ useAuth: jest.fn() }))
jest.mock('@/services/dashboard', () => ({ fetchDashboardSummary: jest.fn() }))

const mockUseAuth = jest.mocked(useAuth)
const mockFetchSummary = jest.mocked(fetchDashboardSummary)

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

const auth = (signedIn: boolean) =>
  mockUseAuth.mockReturnValue({
    isLoaded: true,
    isSignedIn: signedIn,
    userId: signedIn ? 'u1' : null,
    getToken: jest.fn().mockResolvedValue('tok'),
  } as unknown as ReturnType<typeof useAuth>)

const renderWithClient = <T,>(hook: () => T) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  return renderHook(hook, { wrapper })
}

describe('useDashboardSummary', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('dashboardQueryKeys carry the user id under the dashboard root', () => {
    expect(dashboardQueryKeys.root).toEqual(['dashboard'])
    expect(dashboardQueryKeys.summary('u1')).toEqual([
      'dashboard',
      'summary',
      'u1',
    ])
  })

  it('useDashboardSummary returns the summary once signed in', async () => {
    auth(true)
    mockFetchSummary.mockResolvedValue({ ok: true, summary })

    const { result } = renderWithClient(() => useDashboardSummary())

    await waitFor(() => expect(result.current.summary).toEqual(summary))
    expect(result.current.isError).toBe(false)
    const options = mockFetchSummary.mock.calls[0]?.[0]
    await expect(options?.getToken?.()).resolves.toBe('tok')
  })

  it('useDashboardSummary waits for a signed-in session', () => {
    auth(false)

    const { result } = renderWithClient(() => useDashboardSummary())

    expect(mockFetchSummary).not.toHaveBeenCalled()
    expect(result.current.summary).toBeNull()
    expect(result.current.isLoading).toBe(false)
  })

  it('useDashboardSummary reports loading while Clerk loads', () => {
    mockUseAuth.mockReturnValue({
      isLoaded: false,
      isSignedIn: undefined,
      userId: undefined,
      getToken: jest.fn(),
    } as unknown as ReturnType<typeof useAuth>)

    const { result } = renderWithClient(() => useDashboardSummary())

    expect(mockFetchSummary).not.toHaveBeenCalled()
    expect(result.current.isLoading).toBe(true)
  })

  it('useDashboardSummary throws the service error message', async () => {
    auth(true)
    mockFetchSummary.mockResolvedValue({
      ok: false,
      error: { statusCode: 500, message: 'Server down', errors: [] },
    })

    const { result } = renderWithClient(() => useDashboardSummary())

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.errorMessage).toBe('Server down')
    expect(result.current.summary).toBeNull()
  })
})
