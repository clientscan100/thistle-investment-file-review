import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

/** A step without an `href` is shown as plain text, for levels that have no page of their own. */
export type Crumb = { label: string; href?: string }

/** Lists the pages above the current one; the page heading itself is the last step. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, i) => (
          <li key={`${item.href ?? 'text'}-${item.label}`} className="flex min-w-0 items-center gap-1">
            {i > 0 ? <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" /> : null}
            {item.href ? (
              <Link href={item.href} className="max-w-64 truncate rounded-sm py-1 hover:text-foreground hover:underline">
                {item.label}
              </Link>
            ) : (
              <span className="max-w-64 truncate py-1">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
