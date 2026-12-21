import { cn } from '@/lib/utils'

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-8 items-center justify-center rounded-md bg-sidebar-indicator font-serif text-lg font-semibold text-brand',
        className,
      )}
    >
      F
    </span>
  )
}

export function ThistleLogo({ variant = 'dark', className }: { variant?: 'dark' | 'light'; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static SVG, no optimisation needed
    <img
      src={variant === 'light' ? '/brand/thistle-consulting-light.svg' : '/brand/thistle-consulting.svg'}
      alt="Thistle Consulting, part of the Thistle Group"
      width={751}
      height={257}
      className={cn('h-auto', className)}
    />
  )
}
