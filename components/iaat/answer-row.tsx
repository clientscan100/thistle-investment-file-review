'use client'

import { useId, useState, useTransition, type MouseEvent } from 'react'
import { Check, FileText, Pencil, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import type { ActionResult } from '@/app/actions/firm'
import { decideAnswer, undoDecision } from '@/app/actions/iaat'
import { Hint } from '@/components/iaat/hint'
import { StatusBadge } from '@/components/iaat/status-badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { DateText } from '@/components/app/date-text'
import { formatSource, perText, reviewIsOutdated, type Basis, type Evidence, type SheetItem } from '@/lib/iaat/types'
import { ageOn, displayValue } from '@/lib/iaat/values'
import { cn } from '@/lib/utils'

export function AnswerRow({
  caseId,
  item,
  adviceDate,
  basis,
  selected,
  selectedAnswer,
  fileNames,
  onSelectAnswer,
  onShowSource,
  onDecided,
}: {
  caseId: string
  item: SheetItem
  adviceDate: string | null
  /** Whether this amount is monthly or annual. Null when that does not apply or is not known. */
  basis: Basis | null
  selected: Evidence | null
  selectedAnswer: boolean
  fileNames: Map<string, string>
  onSelectAnswer: () => void
  onShowSource: (evidence: Evidence) => void
  onDecided: (key: string, undone: boolean) => void
}) {
  const { field, answer, review } = item
  const [editing, setEditing] = useState(false)
  const [pending, startSave] = useTransition()

  function run(action: () => Promise<ActionResult>, undone = false) {
    startSave(async () => {
      const result = await action()
      if (!result.ok) return void toast.error(result.error)
      setEditing(false)
      onDecided(item.key, undone)
    })
  }

  const accept = (value: string | null) => run(() => decideAnswer(caseId, item.key, value))
  const outdated = reviewIsOutdated(review, answer)
  const best = answer?.candidates[0]
  // The auditor may have picked a different answer, so the source shown has to belong to the one in use.
  const current = answer?.candidates.find((c) => c.value === item.value)
  const others = answer?.candidates.filter((c) => c !== current) ?? []
  const isFoundAnswer = item.value === (answer?.value ?? null)
  const isAge = field.id === 'client_dob' || field.id === 'partner_dob'
  const show = (value: string | null) => (value === null ? '' : `${displayValue(field, value)}${perText(basis)}`)
  const foundText = show(answer?.value ?? null)
  const missingBasis = Boolean(field.period && !basis && item.value !== null)

  function handleCardClick(event: MouseEvent<HTMLLIElement>) {
    const target = event.target
    if (target instanceof Element && target.closest('button, a, input, textarea, select, [role="button"]')) return
    onSelectAnswer()
  }

  return (
    <li
      id={`answer-${item.key}`}
      tabIndex={-1}
      onClick={handleCardClick}
      className={cn(
        'flex scroll-mt-24 cursor-pointer flex-col gap-3 px-4 py-4 outline-none transition-colors hover:bg-accent/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        selectedAnswer && 'bg-accent ring-2 ring-inset ring-primary hover:bg-accent',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <h4 className="font-sans text-sm font-normal text-muted-foreground">
          <button
            type="button"
            aria-label={`Select answer: ${field.label}`}
            aria-current={selectedAnswer ? 'true' : undefined}
            onClick={onSelectAnswer}
            className="rounded-sm text-left text-inherit underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {field.label}
            {field.importance === 'essential' ? <span className="ml-2 text-xs font-medium text-brand">Essential</span> : null}
          </button>
        </h4>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {answer ? <StatusBadge status={answer.status} /> : null}
          {review ? (
            <span className={cn('inline-flex items-center gap-1 text-sm', outdated ? 'text-warning-foreground' : 'text-muted-foreground')}>
              <Check className="size-4" aria-hidden="true" />
              {review.decision === 'accepted' ? 'Accepted' : 'Changed'} by {review.reviewer ?? 'a former user'}, <DateText value={review.reviewedAt} time />
            </span>
          ) : null}
        </div>
      </div>

      {editing ? (
        <AnswerEditor item={item} basis={basis} pending={pending} onCancel={() => setEditing(false)} onSave={accept} />
      ) : (
        <>
          <p className={cn('whitespace-pre-line break-words text-base font-medium leading-relaxed', item.value === null && 'font-normal text-muted-foreground')}>
            {item.value === null ? 'Blank' : show(item.value)}
            {isAge && item.value && adviceDate ? <span className="font-normal text-muted-foreground"> (age {ageOn(item.value, adviceDate)} at the time of advice)</span> : null}
          </p>

          {missingBasis ? (
            <p className="text-sm leading-relaxed text-warning-foreground">
              {'Answer "Captured monthly or annually?" for this section, or this amount will be left out of the Excel sheet.'}
            </p>
          ) : null}
          {outdated ? (
            <p className="text-sm leading-relaxed text-warning-foreground">
              The documents now give {foundText ? `"${foundText}"` : 'no answer'}, which is different from when this was decided.
            </p>
          ) : null}
          {current ? <Sources evidence={current.evidence} selected={selected} fileNames={fileNames} onShowSource={onShowSource} /> : null}

          {others.length ? (
            <div className="flex flex-col gap-2 rounded-md border border-warning/40 bg-warning-muted/50 p-3">
              <p className="text-sm font-medium text-warning-foreground">{others.length === 1 ? 'Another answer was found' : 'Other answers were found'}</p>
              <ul className="flex flex-col gap-2">
                {others.map((c) => (
                  <li key={c.value} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="text-sm font-medium">{show(c.value)}</span>
                    <Sources evidence={c.evidence} selected={selected} fileNames={fileNames} onShowSource={onShowSource} />
                    {review ? null : (
                      <Hint label="Use this answer instead of the one FileTrace picked.">
                        <Button size="sm" variant="outline" className="ml-auto" disabled={pending} onClick={() => accept(c.value)}>
                          Use this<span className="sr-only"> answer: {show(c.value)}</span>
                        </Button>
                      </Hint>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {answer?.reason && isFoundAnswer ? <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{answer.reason}</p> : null}
          {best?.note && !answer?.reason && isFoundAnswer ? <p className="text-sm leading-relaxed text-muted-foreground text-pretty">{best.note}</p> : null}
          {answer?.warnings.map((w) => (
            <p key={w} className="text-sm leading-relaxed text-warning-foreground text-pretty">
              {w}
            </p>
          ))}

          <div className="flex flex-wrap gap-2">
            {review && !outdated ? null : (
              <Hint
                label={
                  answer?.value
                    ? outdated
                      ? 'Replace your earlier decision with what the documents say now.'
                      : 'Confirm this answer is correct. It goes in the Excel sheet as shown.'
                    : 'Confirm this answer should be left blank in the Excel sheet.'
                }
              >
                <Button size="sm" disabled={pending} onClick={() => accept(answer?.value ?? null)}>
                  <Check aria-hidden="true" />
                  {answer?.value ? (outdated ? 'Use the new answer' : 'Accept') : 'Leave blank'}
                  <span className="sr-only">: {field.label}</span>
                </Button>
              </Hint>
            )}
            {outdated ? (
              <Hint label="Keep what you decided before, even though the documents now say something different.">
                <Button size="sm" variant="outline" disabled={pending} onClick={() => accept(item.value)}>
                  Keep my answer<span className="sr-only">: {field.label}</span>
                </Button>
              </Hint>
            ) : null}
            <Hint label="Type your own answer instead.">
              <Button size="sm" variant="outline" disabled={pending} onClick={() => setEditing(true)}>
                <Pencil aria-hidden="true" />
                Change<span className="sr-only">: {field.label}</span>
              </Button>
            </Hint>
            {review ? (
              <Hint label="Remove your decision so this answer needs checking again.">
                <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => undoDecision(caseId, item.key), true)}>
                  <Undo2 aria-hidden="true" />
                  Undo<span className="sr-only"> decision: {field.label}</span>
                </Button>
              </Hint>
            ) : null}
          </div>
        </>
      )}
    </li>
  )
}

export function Sources({
  evidence,
  selected,
  fileNames,
  onShowSource,
}: {
  evidence: Evidence[]
  selected: Evidence | null
  fileNames: Map<string, string>
  onShowSource: (evidence: Evidence) => void
}) {
  const unique = evidence.filter((e, i, all) => all.findIndex((o) => o.documentId === e.documentId && o.page === e.page) === i)
  return (
    <span className="flex min-w-0 max-w-full flex-wrap gap-1.5">
      {unique.map((e) => {
        const fileName = fileNames.get(e.documentId)
        return (
          <button
            key={`${e.documentId}-${e.page}`}
            type="button"
            aria-pressed={selected === e}
            title={fileName ? `${formatSource(e)} in ${fileName}` : undefined}
            onClick={() => onShowSource(e)}
            className={cn(
              'inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
              selected === e && 'border-primary bg-accent',
            )}
          >
            <FileText className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="shrink-0">{formatSource(e)}</span>
            {fileName ? (
              <>
                <span aria-hidden="true" className="shrink-0 text-muted-foreground">
                  ·
                </span>
                <span className="min-w-0 truncate font-normal text-muted-foreground">{fileName}</span>
              </>
            ) : null}
          </button>
        )
      })}
    </span>
  )
}

const LEAVE_BLANK = '__blank__'
const OWN_WORDS = '__own_words__'

function AnswerEditor({
  item,
  basis,
  pending,
  onCancel,
  onSave,
}: {
  item: SheetItem
  basis: Basis | null
  pending: boolean
  onCancel: () => void
  onSave: (value: string | null) => void
}) {
  const { field } = item
  const id = useId()
  const hintId = field.hint ? `${id}-hint` : undefined
  const [value, setValue] = useState(item.value ?? '')
  const onList = !field.options || value === '' || field.options.includes(value)
  const [ownWords, setOwnWords] = useState(!onList)
  const unit = field.kind === 'money' ? `in pounds${perText(basis)}` : field.kind === 'percent' ? 'as a percentage' : null

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        onSave(value)
      }}
    >
      <Label htmlFor={id} className="sr-only">
        {field.label}
        {unit ? `, ${unit}` : ''}
      </Label>
      {field.options && !ownWords ? (
        <Select
          value={value || LEAVE_BLANK}
          onValueChange={(v) => {
            if (v === OWN_WORDS) {
              setOwnWords(true)
              setValue('')
            } else setValue(v === LEAVE_BLANK ? '' : v)
          }}
        >
          <SelectTrigger id={id} aria-describedby={hintId} className="w-full max-w-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={LEAVE_BLANK}>Leave blank</SelectItem>
            {field.options.map((o) => (
              <SelectItem key={o} value={o}>
                {o}
              </SelectItem>
            ))}
            {field.allowOffList ? <SelectItem value={OWN_WORDS}>Something else</SelectItem> : null}
          </SelectContent>
        </Select>
      ) : field.kind === 'text' ? (
        <Textarea id={id} aria-describedby={hintId} autoFocus rows={4} maxLength={5000} value={value} onChange={(e) => setValue(e.target.value)} />
      ) : (
        <div className="flex max-w-sm items-center gap-2">
          {field.kind === 'money' ? <span aria-hidden="true">£</span> : null}
          <Input
            id={id}
            aria-describedby={hintId}
            autoFocus
            type={field.kind === 'date' ? 'date' : 'text'}
            inputMode={field.kind === 'money' || field.kind === 'percent' ? 'decimal' : undefined}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          {field.kind === 'percent' ? <span aria-hidden="true">%</span> : null}
          {basis ? (
            <span aria-hidden="true" className="shrink-0 text-sm text-muted-foreground">
              {perText(basis)}
            </span>
          ) : null}
        </div>
      )}
      {field.hint ? (
        <p id={hintId} className="text-sm leading-relaxed text-muted-foreground text-pretty">
          {field.hint}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Hint label="Save your answer. It goes in the Excel sheet as you typed it.">
          <Button type="submit" size="sm" disabled={pending}>
            Save
          </Button>
        </Hint>
        <Hint label="Close without saving. The answer stays as it was.">
          <Button type="button" size="sm" variant="outline" disabled={pending} onClick={onCancel}>
            Cancel
          </Button>
        </Hint>
      </div>
    </form>
  )
}
