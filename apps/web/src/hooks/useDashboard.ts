'use client'

import { useAuth } from '@clerk/nextjs'
import { useQuery } from '@tanstack/react-query'

import { CLERK_SESSION_TEMPLATE } from '@/constants/common'
import { fetchDashboardSummary } from '@/services/dashboard'
import type { DashboardSummary } from '@/types/dashboard'
import {
  detailQueryOptions,
  toQueryResult,
  type QueryResultState,
} from '@/utils/query'

/** Keys under the one `['dashboard']` root, each carrying the user id. */
export const dashboardQueryKeys = {
  root: ['dashboard'] as const,
  summary: (userId: string) => ['dashboard', 'summary', userId] as const,
}

export interface UseDashboardSummaryResult extends QueryResultState {
  summary: DashboardSummary | null
}

/** The admin Overview KPIs; waits for a signed-in Clerk session. */
export function useDashboardSummary(): UseDashboardSummaryResult {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth()

  const query = useQuery({
    queryKey: dashboardQueryKeys.summary(userId ?? ''),
    queryFn: async () => {
      const result = await fetchDashboardSummary({
        getToken: () => getToken({ template: CLERK_SESSION_TEMPLATE }),
      })
      if (!result.ok) throw new Error(result.error.message)
      return result.summary
    },
    enabled: Boolean(isLoaded && isSignedIn && userId),
    ...detailQueryOptions,
    // Order and stock changes do not invalidate this key: read it on each visit.
    staleTime: 0,
  })

  return {
    summary: query.data ?? null,
    ...toQueryResult(query),
    // A query waiting for Clerk is disabled, so `toQueryResult` reports no loading.
    isLoading: query.isPending && (!isLoaded || Boolean(isSignedIn && userId)),
  }
}
