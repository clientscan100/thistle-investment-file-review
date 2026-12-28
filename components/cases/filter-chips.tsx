import Link from 'next/link'
import { cn } from '@/lib/utils'

export type FilterChip = { label: string; count: number; href: string; active: boolean }

/** A labelled row of filter links. The active chip is marked for screen readers as well as by colour. */
export function FilterChips({ heading, chips }: { heading: string; chips: FilterChip[] }) {
  return (
    <nav aria-label={heading} className="flex flex-wrap items-center gap-2">
      <span aria-hidden="true" className="mr-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {heading}
      </span>
      {chips.map((chip) => (
        <Link
          key={chip.label}
          href={chip.href}
          replace
          aria-current={chip.active ? 'true' : undefined}
          className={cn(
            'inline-flex min-h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors',
            chip.active
              ? 'border-brand bg-brand text-brand-foreground'
              : 'border-border bg-card text-foreground hover:bg-brand-muted',
          )}
        >
          {chip.label}
          <span className={cn('text-xs', chip.active ? 'text-brand-foreground/80' : 'text-muted-foreground')}>{chip.count}</span>
        </Link>
      ))}
    </nav>
  )
}
