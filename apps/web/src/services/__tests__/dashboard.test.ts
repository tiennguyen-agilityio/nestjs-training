import { API_ROUTES } from '@/constants/routes'
import { fetchDashboardSummary } from '@/services/dashboard'
import type { DashboardSummary } from '@/types/dashboard'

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

const fetchResponse = (body: unknown, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
  text: async () => (body === undefined ? '' : JSON.stringify(body)),
})

const requestInit = (fetchMock: jest.Mock) =>
  fetchMock.mock.calls[0]?.[1] as RequestInit

describe('dashboard service', () => {
  const originalFetch = globalThis.fetch

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('fetchDashboardSummary reads GET /dashboard/summary with credentials and the token', async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue(fetchResponse({ data: summary }))
    globalThis.fetch = fetchMock

    const result = await fetchDashboardSummary({
      getToken: async () => 'tok',
    })

    expect(fetchMock.mock.calls[0]?.[0]).toBe(API_ROUTES.DASHBOARD_SUMMARY)
    expect(requestInit(fetchMock).credentials).toBe('include')
    const headers = requestInit(fetchMock).headers as Headers
    expect(headers.get('Authorization')).toBe('Bearer tok')
    expect(result).toEqual({ ok: true, summary })
  })

  it('fetchDashboardSummary returns the API error', async () => {
    const error = { statusCode: 403, message: 'Forbidden', errors: [] }
    globalThis.fetch = jest.fn().mockResolvedValue(fetchResponse(error, 403))

    const result = await fetchDashboardSummary({
      getToken: async () => 'tok',
    })

    expect(result).toEqual({
      ok: false,
      error: expect.objectContaining({ statusCode: 403 }),
    })
  })
})
