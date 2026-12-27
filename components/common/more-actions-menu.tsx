'use client'

import { MoreHorizontal, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

/** Keeps a destructive action one step away from the everyday buttons beside it. */
export function MoreActionsMenu({
  label,
  deleteLabel,
  onDelete,
  compact = false,
}: {
  label: string
  deleteLabel: string
  onDelete: () => void
  /** Smaller, borderless trigger for table rows. */
  compact?: boolean
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={compact ? 'ghost' : 'outline'}
          size="icon"
          className={compact ? 'size-9' : 'size-10'}
          aria-label={label}
          title={label}
        >
          <MoreHorizontal aria-hidden="true" className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem variant="destructive" className="text-sm" onSelect={onDelete}>
          <Trash2 aria-hidden="true" />
          {deleteLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
