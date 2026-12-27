export function PageHeader({
  title,
  label,
  description,
  actions,
  eyebrow,
}: {
  title: string
  /** Small word above the title, for example "Case", so the title can be just the reference. */
  label?: string
  description?: React.ReactNode
  actions?: React.ReactNode
  eyebrow?: React.ReactNode
}) {
  return (
    <header className="flex flex-col gap-4 border-b border-border bg-card px-6 py-6 md:flex-row md:items-end md:justify-between lg:px-10">
      <div className="flex min-w-0 flex-col gap-1">
        {eyebrow ? <div className="text-sm text-muted-foreground">{eyebrow}</div> : null}
        {label ? <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">{label}</p> : null}
        <h1 className="font-serif text-2xl font-semibold text-brand text-balance">{title}</h1>
        {description ? <p className="leading-relaxed text-muted-foreground text-pretty">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
