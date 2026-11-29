import type { ReactNode } from 'react'

import { cn } from '@/utils/styles'

export interface TableColumn {
  key: string
  label: ReactNode
  className?: string
}

export interface TableProps<T> {
  columns: TableColumn[]
  data: T[]
  getRowKey: (item: T, index: number) => string
  renderRow: (item: T, index: number) => ReactNode
  emptyMessage?: ReactNode
  tableClassName?: string
  headerClassName?: string
  emptyRowClassName?: string
  resolveRowClassName?: (item: T, index: number) => string
  /** Below `md`, render each row as a card: one line per cell, labelled by the cell's `data-label`. */
  isStackedOnMobile?: boolean
  stackedBy?: 'viewport' | 'container'
}

const STACKED_ROW_CLASS_NAME = cn(
  'max-md:flex max-md:flex-col max-md:gap-3 max-md:border-b max-md:border-border max-md:p-4',
  'max-md:[&>td]:p-0',
  'max-md:[&>td[data-label]]:flex max-md:[&>td[data-label]]:items-center max-md:[&>td[data-label]]:justify-between max-md:[&>td[data-label]]:gap-4 max-md:[&>td[data-label]]:text-right',
  'max-md:[&>td[data-label]]:before:shrink-0 max-md:[&>td[data-label]]:before:text-xs max-md:[&>td[data-label]]:before:font-semibold max-md:[&>td[data-label]]:before:tracking-widest max-md:[&>td[data-label]]:before:text-muted-foreground max-md:[&>td[data-label]]:before:uppercase max-md:[&>td[data-label]]:before:content-[attr(data-label)]',
)

const CONTAINER_STACKED_ROW_CLASS_NAME = cn(
  '@max-5xl:flex @max-5xl:flex-col @max-5xl:gap-3 @max-5xl:border-b @max-5xl:border-border @max-5xl:p-4',
  '@max-5xl:[&>td]:p-0',
  '@max-5xl:[&>td[data-label]]:flex @max-5xl:[&>td[data-label]]:items-center @max-5xl:[&>td[data-label]]:justify-between @max-5xl:[&>td[data-label]]:gap-4 @max-5xl:[&>td[data-label]]:text-right',
  '@max-5xl:[&>td[data-label]]:before:shrink-0 @max-5xl:[&>td[data-label]]:before:text-xs @max-5xl:[&>td[data-label]]:before:font-semibold @max-5xl:[&>td[data-label]]:before:tracking-widest @max-5xl:[&>td[data-label]]:before:text-muted-foreground @max-5xl:[&>td[data-label]]:before:uppercase @max-5xl:[&>td[data-label]]:before:content-[attr(data-label)]',
)

const STACKED_CLASS_NAMES = {
  viewport: {
    block: 'max-md:block',
    hidden: 'max-md:hidden',
    row: STACKED_ROW_CLASS_NAME,
  },
  container: {
    block: '@max-5xl:block',
    hidden: '@max-5xl:hidden',
    row: CONTAINER_STACKED_ROW_CLASS_NAME,
  },
}

export default function Table<T>({
  columns,
  data,
  getRowKey,
  renderRow,
  emptyMessage = 'No data available.',
  tableClassName = 'w-full table-fixed text-left',
  headerClassName = 'bg-surface-container text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase',
  emptyRowClassName = 'px-6 py-12 text-center text-muted-foreground',
  resolveRowClassName,
  isStackedOnMobile = false,
  stackedBy = 'viewport',
}: TableProps<T>) {
  const stacked = STACKED_CLASS_NAMES[stackedBy]

  return (
    <div
      className={cn(
        'w-full min-w-0',
        isStackedOnMobile && stackedBy === 'container' && '@container',
      )}
    >
      <table className={cn(tableClassName, isStackedOnMobile && stacked.block)}>
        <thead
          className={cn(headerClassName, isStackedOnMobile && stacked.hidden)}
        >
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                className={cn('px-6 py-4 align-middle', column.className)}
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={cn(isStackedOnMobile && stacked.block)}>
          {data.length > 0 ? (
            data.map((item, index) => (
              <tr
                className={cn(
                  index % 2 === 0 ? 'bg-card' : 'bg-background',
                  isStackedOnMobile && stacked.row,
                  resolveRowClassName?.(item, index),
                )}
                key={getRowKey(item, index)}
              >
                {renderRow(item, index)}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length} className={emptyRowClassName}>
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
