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
      T
    </span>
  )
}
