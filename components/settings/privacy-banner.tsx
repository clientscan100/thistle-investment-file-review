import { CircleCheck, ShieldCheck } from 'lucide-react'

export function PrivacyBanner() {
  return (
    <section aria-labelledby="privacy-banner-title" className="flex gap-4 rounded-lg border border-success/40 bg-success-muted/60 p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-success-muted text-success">
        <ShieldCheck className="size-5" aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-1">
        <h2 id="privacy-banner-title" className="flex items-center gap-1.5 text-sm font-semibold text-success">
          Your records are private to your company
          <CircleCheck className="size-4" aria-hidden="true" />
        </h2>
        <p className="text-sm leading-relaxed text-brand">
          Every record carries a permission check, so client information and uploaded documents are only ever visible to members of your company, never to another
          company, even if someone got as far as the database itself. Documents are held in private storage and opened only through short-lived links.
        </p>
      </div>
    </section>
  )
}
