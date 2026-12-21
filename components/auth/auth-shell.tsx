import Link from 'next/link'
import { BrandMark, ThistleLogo } from '@/components/app/brand-mark'

export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description?: string
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background lg:flex-row">
      <aside className="flex flex-col justify-between gap-10 bg-brand px-8 py-10 text-brand-foreground lg:w-[420px] lg:px-12 lg:py-14">
        <Link href="/" className="flex items-center gap-3">
          <BrandMark />
          <span className="font-serif text-xl font-semibold">FileTrace</span>
        </Link>
        <div className="hidden flex-col gap-4 lg:flex">
          <p className="font-serif text-3xl leading-tight text-balance">
            Investment file review, with the key facts already pulled out.
          </p>
          <p className="leading-relaxed text-brand-foreground/70">
            Upload fact finds, suitability letters and provider statements. FileTrace reads them and lists the data
            points your reviewers need, with the source quote for every value.
          </p>
        </div>
        <div className="flex flex-col gap-4">
          <ThistleLogo variant="light" className="w-44" />
          <p className="hidden text-xs text-brand-foreground/50 lg:block">For authorised users only.</p>
        </div>
      </aside>
      <main id="main-content" className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-serif text-2xl font-semibold text-brand text-balance">{title}</h1>
            {description ? <p className="leading-relaxed text-muted-foreground">{description}</p> : null}
          </div>
          {children}
          {footer ? <div className="text-sm text-muted-foreground">{footer}</div> : null}
        </div>
      </main>
    </div>
  )
}
