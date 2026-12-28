import Link from 'next/link'
import { Info } from 'lucide-react'

export function HelpSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="flex scroll-mt-20 flex-col gap-4">
      <h2 id={`${id}-heading`} className="font-serif text-xl font-semibold text-brand text-balance">
        {title}
      </h2>
      <div className="flex flex-col gap-4 leading-relaxed text-pretty">{children}</div>
    </section>
  )
}

export function HelpSteps({ children }: { children: React.ReactNode }) {
  return (
    <ol className="flex list-decimal flex-col gap-2 pl-6 marker:font-medium marker:text-brand">{children}</ol>
  )
}

export function HelpTerms({ items }: { items: { term: string; description: React.ReactNode }[] }) {
  return (
    <dl className="divide-y divide-border rounded-lg border border-border bg-card">
      {items.map((item) => (
        <div key={item.term} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:gap-6">
          <dt className="shrink-0 font-medium sm:w-40">{item.term}</dt>
          <dd className="text-muted-foreground">{item.description}</dd>
        </div>
      ))}
    </dl>
  )
}

export function HelpNote({ children }: { children: React.ReactNode }) {
  return (
    <div role="note" className="flex items-start gap-3 rounded-lg border border-border bg-brand-muted px-4 py-3 text-sm">
      <Info className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
      <p className="text-pretty">{children}</p>
    </div>
  )
}

export function HelpLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="font-medium text-brand underline underline-offset-2 hover:no-underline">
      {children}
    </Link>
  )
}
