import { FolderOpen, Layers } from 'lucide-react'
import { CaseFormDialog, type ProjectOption } from '@/components/cases/case-form-dialog'
import { CasesList, type CaseRow } from '@/components/cases/cases-list'
import { DeleteProjectButton } from '@/components/cases/delete-project-button'
import { ProjectFormDialog } from '@/components/cases/project-form-dialog'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'

const caseCountLabel = (n: number) => `${n} ${n === 1 ? 'case' : 'cases'}`

export function ProjectCaseGroups({
  clientId,
  projects,
  cases,
  canDelete,
}: {
  clientId: string
  projects: ProjectOption[]
  cases: CaseRow[]
  canDelete: boolean
}) {
  if (!projects.length && !cases.length) {
    return (
      <Empty className="rounded-lg border border-dashed border-border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderOpen aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>No projects or cases yet</EmptyTitle>
          <EmptyDescription>Add a case to start uploading documents. Add a project first if you want to group cases.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  const ungrouped = cases.filter((c) => !c.projectId)

  return (
    <div className="flex flex-col gap-6">
      {projects.map((project) => {
        const projectCases = cases.filter((c) => c.projectId === project.id)
        const headingId = `project-${project.id}`
        return (
          <section key={project.id} aria-labelledby={headingId} className="flex flex-col gap-3 rounded-xl border border-brand/20 bg-brand-muted p-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand text-brand-foreground">
                  <Layers className="size-5" aria-hidden="true" />
                </span>
                <h3 id={headingId} className="flex min-w-0 flex-col font-sans text-brand">
                  <span className="text-xs font-medium text-muted-foreground">
                    Project · {caseCountLabel(projectCases.length)}
                  </span>
                  <span className="min-w-0 break-words text-base font-semibold leading-snug">{project.project_ref}</span>
                </h3>
              </div>
              <div className="flex items-center gap-1">
                <CaseFormDialog mode="create" clientId={clientId} projects={projects} project={project} />
                <ProjectFormDialog mode="edit" project={project} />
                {canDelete ? (
                  <DeleteProjectButton id={project.id} projectRef={project.project_ref} caseCount={projectCases.length} />
                ) : null}
              </div>
            </div>
            {projectCases.length ? (
              <div className="overflow-hidden rounded-lg border border-border bg-card sm:ml-13">
                <CasesList clientId={clientId} cases={projectCases} projects={projects} />
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-brand/20 px-4 py-4 text-sm text-muted-foreground sm:ml-13">
                No cases in this project yet.
              </p>
            )}
          </section>
        )
      })}

      {ungrouped.length ? (
        <section aria-labelledby="ungrouped-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 id="ungrouped-heading" className="font-sans text-sm font-semibold text-brand">
              Cases not in a project
            </h3>
            <span className="text-xs text-muted-foreground">{caseCountLabel(ungrouped.length)}</span>
          </div>
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <CasesList clientId={clientId} cases={ungrouped} projects={projects} />
          </div>
        </section>
      ) : null}
    </div>
  )
}
