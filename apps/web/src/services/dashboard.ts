import { API_FALLBACK_ERRORS } from '@/constants/messages'
import { API_ROUTES } from '@/constants/routes'
import { apiClient } from '@/services/api'
import type { ApiErrorResponse, Response as ApiResponse } from '@/types/api'
import type { DashboardSummary } from '@/types/dashboard'

/** `GET /dashboard/summary`: the API answers 403 to anyone but an active admin. */
export async function fetchDashboardSummary(
  options: { getToken?: () => Promise<string | null> } = {},
): Promise<
  | { ok: true; summary: DashboardSummary }
  | { ok: false; error: ApiErrorResponse }
> {
  const result = await apiClient.get<ApiResponse<DashboardSummary>>(
    API_ROUTES.DASHBOARD_SUMMARY,
    {
      getToken: options.getToken,
      fallbackError: API_FALLBACK_ERRORS.DASHBOARD_SUMMARY_LOAD,
    },
  )
  if (!result.ok) {
    return {
      ok: false,
      error: result.errorResponse ?? {
        statusCode: result.status ?? 500,
        message: result.error,
        errors: [],
      },
    }
  }

  return { ok: true, summary: result.data.data }
}
