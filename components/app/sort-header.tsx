import Link from 'next/link'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export type SortDir = 'asc' | 'desc'

export function parseSort<K extends string>(
  sort: string | string[] | undefined,
  dir: string | string[] | undefined,
  allowed: readonly K[],
  fallback: { key: K; dir: SortDir },
): { key: K; dir: SortDir } {
  const key = typeof sort === 'string' && (allowed as readonly string[]).includes(sort) ? (sort as K) : fallback.key
  const direction: SortDir = dir === 'asc' || dir === 'desc' ? dir : key === fallback.key ? fallback.dir : 'asc'
  return { key, dir: direction }
}

/** A column heading that sorts the list by linking to the same page with new sort parameters. */
export function SortHeader({
  label,
  sortKey,
  active,
  dir,
  path,
  params,
  className,
}: {
  label: string
  sortKey: string
  active: boolean
  dir: SortDir
  path: string
  /** Other parameters to keep, such as the search term or a status filter. */
  params: Record<string, string | undefined>
  className?: string
}) {
  const nextDir: SortDir = active && dir === 'asc' ? 'desc' : 'asc'
  const search = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v) search.set(k, v)
  search.set('sort', sortKey)
  search.set('dir', nextDir)
  const Icon = active ? (dir === 'asc' ? ArrowUp : ArrowDown) : ChevronsUpDown

  return (
    <th scope="col" aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn('px-4 py-3 font-medium', className)}>
      <Link
        href={`${path}?${search.toString()}`}
        replace
        className={cn(
          'inline-flex min-h-8 items-center gap-1.5 rounded-sm uppercase tracking-wide hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
          active && 'text-foreground',
        )}
      >
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
        <span className="sr-only">{active ? `, sorted ${dir === 'asc' ? 'ascending' : 'descending'}. Reverse the order.` : ', sort by this column'}</span>
      </Link>
    </th>
  )
}
