import { render, screen } from '@testing-library/react'

import DashboardPage from '@/app/dashboard/page'

jest.mock('@/sections/DashboardOverviewPageContent', () => ({
  __esModule: true,
  default: () => <section aria-label="Overview section" />,
}))

describe('DashboardPage', () => {
  it('DashboardPage renders the Overview section', () => {
    render(<DashboardPage />)

    expect(
      screen.getByRole('region', { name: 'Overview section' }),
    ).toBeInTheDocument()
  })
})
