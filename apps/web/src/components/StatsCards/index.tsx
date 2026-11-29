import { type LucideIcon } from 'lucide-react'

import { cn } from '@/utils/styles'

export interface StatCardItem {
  id: string
  label: string
  value: string | number
  /** The exact value when `value` is shortened (e.g. "$12,345.67" for "$12.3K"): shown on hover and read by screen readers. */
  valueLabel?: string
  footnote?: string
  variant?: 'default' | 'accent'
  icon?: LucideIcon
  footnoteIcon?: LucideIcon
  footnoteTone?: 'muted' | 'success'
}

export interface StatsCardsProps {
  items: StatCardItem[]
  className?: string
}

export const StatCard = ({ item }: { item: StatCardItem }) => {
  const {
    label,
    value,
    valueLabel,
    footnote,
    variant = 'default',
    icon: WatermarkIcon,
    footnoteIcon: FootnoteIcon,
    footnoteTone = 'muted',
  } = item
  const isAccent = variant === 'accent'
  const isShortened = valueLabel !== undefined && valueLabel !== String(value)

  return (
    <article
      data-slot="stats-card"
      className={cn(
        'relative overflow-hidden rounded-3xl border p-6',
        // Three rows (label, value, footnote) shared with the other cards of
        // the grid row, so a two-line label or footnote keeps them aligned.
        'row-span-3 grid grid-rows-subgrid content-start gap-y-3',
        isAccent
          ? 'border-transparent bg-primary text-primary-foreground shadow-md shadow-primary/20'
          : 'border-outline-variant/35 bg-surface-container-high text-on-surface',
      )}
    >
      {isAccent && WatermarkIcon && (
        <WatermarkIcon
          aria-hidden
          className="pointer-events-none absolute -right-4 -bottom-4 size-28 text-primary-foreground/10"
        />
      )}
      <p
        className={cn(
          'text-sm font-semibold tracking-[0.18em] uppercase',
          isAccent
            ? 'text-primary-foreground/70'
            : 'text-on-surface-variant/80',
        )}
      >
        {label}
      </p>
      {/* The size container sits here, not on the card: containment would
          turn off the card's subgrid. The value's font size follows it. */}
      <div className="@container min-w-0">
        <p
          title={isShortened ? valueLabel : undefined}
          className={cn(
            // Narrow cards (four in a row on a laptop) shrink a long value
            // such as a price, and a value that still does not fit wraps.
            'text-3xl leading-none font-bold tabular-nums [overflow-wrap:anywhere] @min-[12rem]:text-4xl @min-[15rem]:text-5xl',
            isAccent ? 'text-primary-foreground' : 'text-on-surface',
          )}
        >
          {isShortened ? (
            <>
              <span aria-hidden>{value}</span>
              <span className="sr-only">{valueLabel}</span>
            </>
          ) : (
            value
          )}
        </p>
      </div>
      {footnote && (
        <p
          className={cn(
            'mt-2 inline-flex items-start gap-2 self-start text-sm',
            footnoteTone === 'success' &&
              !isAccent &&
              'font-semibold text-emerald-700 dark:text-emerald-400',
            footnoteTone === 'muted' &&
              (isAccent
                ? 'text-primary-foreground/85'
                : 'text-on-surface-variant/80'),
          )}
        >
          {FootnoteIcon && <FootnoteIcon aria-hidden className="size-4" />}
          <span>{footnote}</span>
        </p>
      )}
    </article>
  )
}

export function StatsCards({ items, className }: StatsCardsProps) {
  if (items.length === 0) {
    return null
  }

  return (
    <section
      data-slot="stats-cards"
      className={cn(
        'grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4',
        className,
      )}
    >
      {items.map((item) => (
        <StatCard key={item.id} item={item} />
      ))}
    </section>
  )
}

export default StatsCards
