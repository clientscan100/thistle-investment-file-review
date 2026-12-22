import { cn } from '@/lib/utils'

export function BrandMark({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- static SVG, no optimisation needed
    <img
      src="/brand/filetrace-mark.svg"
      alt=""
      aria-hidden="true"
      width={33}
      height={32}
      className={cn('h-8 w-auto shrink-0', className)}
    />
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
