import { Suspense } from 'react'

import DashboardOverviewPageContent from '@/sections/DashboardOverviewPageContent'
import Loading from '@/components/Loading'

export default function DashboardPage() {
  return (
    <Suspense fallback={<Loading size="lg" label="Loading overview page" />}>
      <DashboardOverviewPageContent />
    </Suspense>
  )
}
