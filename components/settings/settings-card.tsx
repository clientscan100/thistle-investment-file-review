export function SettingsCard({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description?: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  const id = `settings-${title.toLowerCase().replace(/\W+/g, '-')}`
  return (
    <section aria-labelledby={id} className="flex flex-col rounded-lg border border-border bg-card">
      <div className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <h2 id={id} className="font-serif text-lg font-semibold text-brand">
          {title}
        </h2>
        {description ? <p className="text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      <div className="flex flex-col gap-4 px-5 py-5">{children}</div>
      {footer ? <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div> : null}
    </section>
  )
}
