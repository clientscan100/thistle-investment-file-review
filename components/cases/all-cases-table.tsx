import Link from 'next/link'
import { CheckCircle2, CircleAlert, CircleDashed, ClipboardCheck, FileX, FolderOpen, LoaderCircle } from 'lucide-react'
import { ClickableRow } from '@/components/app/clickable-row'
import { SortHeader, type SortDir } from '@/components/app/sort-header'
import { CaseMoreMenu } from '@/components/cases/delete-case-button'
import type { SheetState } from '@/components/cases/iaat-callout'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { DateText } from '@/components/app/date-text'
import { cn } from '@/lib/utils'

export type CaseReadStatus = 'empty' | 'reading' | 'failed' | 'read'

export const SHEET_LABELS: Record<SheetState, string> = {
  none: 'Not generated',
  running: 'Generating',
  failed: 'Did not finish',
  done: 'Ready to review',
}

const SHEET_STYLE: Record<SheetState, { icon: typeof CheckCircle2; className: string }> = {
  none: { icon: CircleDashed, className: 'text-muted-foreground' },
  running: { icon: LoaderCircle, className: 'text-brand' },
  failed: { icon: CircleAlert, className: 'text-destructive' },
  done: { icon: ClipboardCheck, className: 'text-success' },
}

export function SheetCell({ sheet, hasDocuments }: { sheet: SheetState; hasDocuments: boolean }) {
  if (sheet === 'none' && !hasDocuments) return <span className="text-muted-foreground">—</span>
  const { icon: Icon, className } = SHEET_STYLE[sheet]
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', className)}>
      <Icon className={cn('size-4', sheet === 'running' && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
      {SHEET_LABELS[sheet]}
    </span>
  )
}

export const CASE_STATUS_LABELS: Record<CaseReadStatus, string> = {
  empty: 'No documents',
  reading: 'Reading',
  failed: 'Needs a retry',
  read: 'Read',
}

export type AllCasesRow = {
  id: string
  caseRef: string
  clientId: string
  clientName: string
  projectRef: string | null
  documentCount: number
  status: CaseReadStatus
  sheet: SheetState
  createdAt: string
}

export type CaseSortKey = 'case' | 'client' | 'documents' | 'status' | 'sheet' | 'added'

const STATUS_STYLE: Record<CaseReadStatus, { icon: typeof CheckCircle2; className: string }> = {
  empty: { icon: FileX, className: 'text-muted-foreground' },
  reading: { icon: LoaderCircle, className: 'text-brand' },
  failed: { icon: CircleAlert, className: 'text-destructive' },
  read: { icon: CheckCircle2, className: 'text-success' },
}

export function StatusCell({ status }: { status: CaseReadStatus }) {
  const { icon: Icon, className } = STATUS_STYLE[status]
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', className)}>
      <Icon className={cn('size-4', status === 'reading' && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />
      {CASE_STATUS_LABELS[status]}
    </span>
  )
}

export function AllCasesTable({
  cases,
  searching,
  canDelete,
  sort,
  dir,
  params,
}: {
  cases: AllCasesRow[]
  searching: boolean
  /** Only owners and admins may delete a case. */
  canDelete: boolean
  sort: CaseSortKey
  dir: SortDir
  /** Search term and status filter, kept when the column order changes. */
  params: Record<string, string | undefined>
}) {
  if (cases.length === 0) {
    return (
      <Empty className="rounded-lg border border-dashed border-border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderOpen aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>{searching ? 'No matching cases' : 'No cases yet'}</EmptyTitle>
          <EmptyDescription>
            {searching ? (
              'Try a different search or clear the filters.'
            ) : (
              <>
                Cases are added from a client. <Link href="/dashboard">Go to clients</Link>
              </>
            )}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const header = (key: CaseSortKey, label: string, className?: string) => (
    <SortHeader
      label={label}
      sortKey={key}
      active={sort === key}
      dir={dir}
      path="/dashboard/cases"
      params={params}
      className={className}
    />
  )

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b border-border bg-brand-muted text-left text-xs text-muted-foreground">
          <tr>
            {header('case', 'Case')}
            {header('client', 'Client')}
            <th scope="col" className="hidden px-4 py-3 font-medium uppercase tracking-wide md:table-cell">Project</th>
            {header('status', 'Documents read')}
            {header('sheet', 'Assessment', 'hidden md:table-cell')}
            {header('documents', 'Documents', 'hidden sm:table-cell')}
            {header('added', 'Added', 'hidden lg:table-cell')}
            {canDelete ? (
              <th scope="col" className="w-14 px-2 py-3">
                <span className="sr-only">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {cases.map((c) => (
            <ClickableRow key={c.id} href={`/dashboard/clients/${c.clientId}/cases/${c.id}`}>
              <td className="px-4 py-3">
                <Link
                  href={`/dashboard/clients/${c.clientId}/cases/${c.id}`}
                  className="font-mono font-medium text-brand hover:underline"
                >
                  {c.caseRef}
                </Link>
              </td>
              <td className="px-4 py-3">
                <Link href={`/dashboard/clients/${c.clientId}`} className="text-brand hover:underline">
                  {c.clientName}
                </Link>
              </td>
              <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{c.projectRef ?? '—'}</td>
              <td className="px-4 py-3"><StatusCell status={c.status} /></td>
              <td className="hidden px-4 py-3 md:table-cell"><SheetCell sheet={c.sheet} hasDocuments={c.documentCount > 0} /></td>
              <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">{c.documentCount}</td>
              <td className="hidden px-4 py-3 text-muted-foreground lg:table-cell"><DateText value={c.createdAt} /></td>
              {canDelete ? (
                <td className="px-2 py-1.5 text-right">
                  <CaseMoreMenu id={c.id} caseRef={c.caseRef} inList />
                </td>
              ) : null}
            </ClickableRow>
          ))}
        </tbody>
      </table>
    </div>
  )
}
