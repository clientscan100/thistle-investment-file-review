'use client'

import { useCaseStatus } from '@/components/cases/use-case-status'
import type { SheetProgress } from '@/lib/iaat/types'

export function FillingProgress({ caseId, progress: rendered }: { caseId: string; progress: SheetProgress | null }) {
  const live = useCaseStatus(caseId, true, (s) => (s.sheet?.running ? 'running' : 'stopped'), 'running')
  const progress = live?.sheet?.progress ?? rendered
  const percent = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : null
  const label = percent === null ? 'Reading the documents' : percent >= 100 ? 'Checking the answers' : 'Answering and double-checking'

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card px-5 py-6">
      <p role="status" className="text-sm">
        Filling in the sheet. This page updates when it is finished, and you can leave it and come back.
      </p>
      <div className="flex max-w-md flex-col gap-1.5">
        <div className="flex items-center justify-between gap-4 text-xs text-muted-foreground">
          <span>{label}</span>
          {percent !== null ? <span className="font-medium tabular-nums text-foreground">{percent}%</span> : null}
        </div>
        <div
          role="progressbar"
          aria-label="Filling in the sheet"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent ?? undefined}
          aria-valuetext={percent === null ? label : `${label}, ${percent}%`}
          className="h-1.5 overflow-hidden rounded-full bg-brand/15"
        >
          {percent === null ? (
            <div className="h-full w-1/3 rounded-full bg-primary animate-progress-waiting" />
          ) : (
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-700 ease-out motion-reduce:transition-none"
              style={{ width: `${percent}%` }}
            />
          )}
        </div>
      </div>
    </div>
  )
}
