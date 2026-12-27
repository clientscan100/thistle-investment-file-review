'use client'

import { useId, useState, useTransition } from 'react'
import { Check, Pencil, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import type { ActionResult } from '@/app/actions/firm'
import { decideSummary, undoSummaryDecision } from '@/app/actions/iaat'
import { Sources } from '@/components/iaat/answer-row'
import { Hint } from '@/components/iaat/hint'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { DateText } from '@/components/app/date-text'
import { linesToText, type SheetSummary } from '@/lib/iaat/summary-sheet'
import type { Evidence } from '@/lib/iaat/types'
import { cn } from '@/lib/utils'

export function SummaryCard({
  caseId,
  state,
  selected,
  fileNames,
  onShowSource,
  onDecided,
}: {
  caseId: string
  state: SheetSummary
  selected: Evidence | null
  fileNames: Map<string, string>
  onShowSource: (evidence: Evidence) => void
  onDecided: () => void
}) {
  const { summary, review, lines, outdated } = state
  const [editing, setEditing] = useState(false)
  const [pending, startSave] = useTransition()
  const editorId = useId()
  const [text, setText] = useState('')

  function run(action: () => Promise<ActionResult>) {
    startSave(async () => {
      const result = await action()
      if (!result.ok) return void toast.error(result.error)
      setEditing(false)
      onDecided()
    })
  }

  const canDecide = summary?.status === 'found'
  const ownWords = review?.decision === 'changed'

  return (
    <section aria-labelledby="group-summary" className="flex flex-col gap-2">
      <h3 id="group-summary" className="font-serif text-lg font-semibold text-brand text-balance">
        Recommendation summary
      </h3>
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card px-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
          <p className="text-sm text-muted-foreground">Written from the Suitability Report for the Recommendation Summary tab.</p>
          {review ? (
            <span className={cn('inline-flex items-center gap-1 text-xs', outdated ? 'text-warning-foreground' : 'text-muted-foreground')}>
              <Check className="size-3.5" aria-hidden="true" />
              {review.decision === 'accepted' ? 'Accepted' : 'Changed'} by {review.reviewer ?? 'a former user'}, <DateText value={review.reviewedAt} time />
            </span>
          ) : null}
        </div>

        {!summary ? (
          <p className="text-sm leading-relaxed text-muted-foreground">This sheet was filled in before the summary was added. Fill the sheet in again to write it.</p>
        ) : !canDecide ? (
          <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{summary.reason ?? 'No summary was written.'}</p>
        ) : editing ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              run(() => decideSummary(caseId, text))
            }}
          >
            <Label htmlFor={editorId} className="sr-only">
              Recommendation summary
            </Label>
            <Textarea id={editorId} autoFocus rows={14} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} />
            <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
              {'Start each sentence with a dash. A line without a dash is a heading. Words you write yourself have no source in the Excel sheet.'}
            </p>
            <div className="flex gap-2">
              <Hint label="Save your summary. It goes in the Excel sheet as you wrote it.">
                <Button type="submit" size="sm" disabled={pending}>
                  Save
                </Button>
              </Hint>
              <Hint label="Close without saving. The summary stays as it was.">
                <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </Hint>
            </div>
          </form>
        ) : (
          <>
            {lines.length === 0 ? (
              <p className="text-base text-muted-foreground">Blank</p>
            ) : (
              <div className="flex flex-col gap-2">
                {lines.map((line, i) =>
                  line.kind === 'heading' ? (
                    <h4 key={i} className={cn('font-sans text-sm font-semibold', i > 0 && 'mt-2')}>
                      {line.text}
                    </h4>
                  ) : (
                    <div key={i} className="flex flex-col gap-1.5">
                      <p className="break-words text-base leading-relaxed text-pretty">{line.text}</p>
                      {line.evidence.length ? <Sources evidence={line.evidence} selected={selected} fileNames={fileNames} onShowSource={onShowSource} /> : null}
                    </div>
                  ),
                )}
              </div>
            )}

            {outdated ? (
              <p className="text-sm leading-relaxed text-warning-foreground">The documents now give a different summary from when this was decided.</p>
            ) : null}
            {summary.warnings.map((w) => (
              <p key={w} className="text-sm leading-relaxed text-warning-foreground text-pretty">
                {w}
              </p>
            ))}

            <div className="flex flex-wrap gap-2">
              {review && !outdated ? null : (
                <Hint
                  label={
                    outdated
                      ? 'Replace your earlier decision with the summary the documents now give.'
                      : 'Confirm this summary is correct. It goes in the Excel sheet as written.'
                  }
                >
                  <Button size="sm" disabled={pending} onClick={() => run(() => decideSummary(caseId, null))}>
                    <Check aria-hidden="true" />
                    {outdated ? 'Use the new summary' : 'Accept'}
                    <span className="sr-only">: recommendation summary</span>
                  </Button>
                </Hint>
              )}
              {outdated && ownWords ? (
                <Hint label="Keep the summary you wrote, even though the documents now give a different one.">
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => decideSummary(caseId, review?.value ?? ''))}>
                    Keep my wording<span className="sr-only">: recommendation summary</span>
                  </Button>
                </Hint>
              ) : null}
              <Hint label="Edit the summary yourself.">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pending}
                  onClick={() => {
                    setText(ownWords ? (review?.value ?? '') : linesToText(lines))
                    setEditing(true)
                  }}
                >
                  <Pencil aria-hidden="true" />
                  Change<span className="sr-only">: recommendation summary</span>
                </Button>
              </Hint>
              {review ? (
                <Hint label="Remove your decision so the summary needs checking again.">
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => undoSummaryDecision(caseId))}>
                    <Undo2 aria-hidden="true" />
                    Undo<span className="sr-only"> decision: recommendation summary</span>
                  </Button>
                </Hint>
              ) : null}
            </div>
          </>
        )}
      </div>
    </section>
  )
}
