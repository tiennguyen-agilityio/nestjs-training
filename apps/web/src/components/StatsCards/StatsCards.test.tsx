import { Mail, UserPlus } from 'lucide-react'
import { render, screen, within } from '@testing-library/react'

import { StatsCards } from '@/components/StatsCards'

describe('StatsCards', () => {
  it('renders nothing for empty items', () => {
    const { container } = render(<StatsCards items={[]} />)

    expect(container.querySelector('[data-slot="stats-cards"]')).toBeNull()
  })

  it('renders all cards with label and values', () => {
    render(
      <StatsCards
        items={[
          { id: 'users', label: 'Total users', value: '1,284' },
          { id: 'baristas', label: 'Active baristas', value: 42 },
        ]}
      />,
    )

    expect(screen.getByText('Total users')).toBeInTheDocument()
    expect(screen.getByText('1,284')).toBeInTheDocument()
    expect(screen.getByText('Active baristas')).toBeInTheDocument()
    expect(screen.getByText('42')).toBeInTheDocument()
    expect(document.querySelectorAll('[data-slot="stats-card"]')).toHaveLength(
      2,
    )
  })

  it('StatsCards scales the value to the card width and wraps a long value', () => {
    render(
      <StatsCards
        items={[{ id: 'revenue', label: 'Paid revenue', value: '$12,345.67' }]}
      />,
    )

    const value = screen.getByText('$12,345.67')
    // A wrapper, not the card, is the size container the font size follows:
    // containment on the card would turn off its subgrid.
    expect(value.parentElement).toHaveClass('@container')
    expect(value.closest('[data-slot="stats-card"]')).not.toHaveClass(
      '@container',
    )
    expect(value).toHaveClass(
      'text-3xl',
      '@min-[12rem]:text-4xl',
      '@min-[15rem]:text-5xl',
      '[overflow-wrap:anywhere]',
    )
    expect(value).not.toHaveClass('text-5xl')
  })

  it('StatsCards shows the exact value on hover and to screen readers when the value is shortened', () => {
    const { container } = render(
      <StatsCards
        items={[
          {
            id: 'revenue',
            label: 'Paid revenue',
            value: '$12.3K',
            valueLabel: '$12,345.67',
          },
          { id: 'orders', label: 'Orders', value: 7, valueLabel: '7' },
        ]}
      />,
    )

    const [revenue, orders] = [
      ...container.querySelectorAll('[data-slot="stats-card"]'),
    ] as HTMLElement[]
    const shown = within(revenue).getByText('$12.3K')
    expect(shown).toHaveAttribute('aria-hidden', 'true')
    expect(shown.closest('p')).toHaveAttribute('title', '$12,345.67')
    expect(within(revenue).getByText('$12,345.67')).toHaveClass('sr-only')
    // Not shortened: no hover text, no second copy.
    const plain = within(orders).getByText('7')
    expect(plain.closest('p')).not.toHaveAttribute('title')
    expect(within(orders).getAllByText('7')).toHaveLength(1)
  })

  it('StatsCards lines up label, value and footnote rows across the cards of a row', () => {
    const { container } = render(
      <StatsCards
        items={[
          {
            id: 'on-sale',
            label: 'Products on sale',
            value: 12,
            footnote: 'of 19 in the catalog',
          },
          { id: 'low', label: 'Low stock', value: 6 },
        ]}
      />,
    )

    const grid = container.querySelector('[data-slot="stats-cards"]')
    expect(grid).toHaveClass('grid')
    const [onSale, low] = [
      ...container.querySelectorAll('[data-slot="stats-card"]'),
    ] as HTMLElement[]
    // Each card spans three rows of the grid and shares them (subgrid), so
    // a two-line label or footnote in one card moves the rows of all cards.
    for (const card of [onSale, low]) {
      expect(card).toHaveClass('row-span-3', 'grid', 'grid-rows-subgrid')
    }
    // The card's own grid items: label, value, footnote.
    const rows = [...onSale.children]
    expect(rows.map((row) => row.textContent)).toEqual([
      'Products on sale',
      '12',
      'of 19 in the catalog',
    ])
  })

  it('applies accent styles and renders watermark icon', () => {
    render(
      <StatsCards
        items={[
          {
            id: 'pending',
            label: 'Pending invites',
            value: '07',
            variant: 'accent',
            icon: UserPlus,
          },
        ]}
      />,
    )

    const card = screen
      .getByText('Pending invites')
      .closest('[data-slot="stats-card"]')
    expect(card).toHaveClass('bg-primary')
    expect(card).toHaveClass('text-primary-foreground')
    expect(document.querySelector('svg')).toBeInTheDocument()
  })

  it('renders footnote icon and success tone class', () => {
    render(
      <StatsCards
        items={[
          {
            id: 'users',
            label: 'Total users',
            value: '1,284',
            footnote: '+12% this month',
            footnoteTone: 'success',
            footnoteIcon: Mail,
          },
        ]}
      />,
    )

    const footnote = screen.getByText('+12% this month').closest('p')
    expect(footnote).toHaveClass('text-emerald-700')
    expect(footnote?.querySelector('svg')).toBeInTheDocument()
  })
})
