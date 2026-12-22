import { FolderKanban, FolderOpen } from 'lucide-react'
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
    <div className="flex flex-col gap-4">
      {projects.map((project) => {
        const projectCases = cases.filter((c) => c.projectId === project.id)
        const headingId = `project-${project.id}`
        return (
          <section key={project.id} aria-labelledby={headingId} className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border bg-brand-muted py-2 pl-4 pr-2">
              <div className="flex min-w-0 items-center gap-3">
                <FolderKanban className="size-4 shrink-0 text-brand" aria-hidden="true" />
                <h3 id={headingId} className="min-w-0 break-words font-sans text-sm font-semibold text-brand">
                  <span className="sr-only">Project </span>
                  {project.project_ref}
                </h3>
                <span className="shrink-0 text-xs text-muted-foreground">{caseCountLabel(projectCases.length)}</span>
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
              <CasesList clientId={clientId} cases={projectCases} />
            ) : (
              <p className="px-4 py-4 text-sm text-muted-foreground">No cases in this project yet.</p>
            )}
          </section>
        )
      })}

      {ungrouped.length ? (
        <section aria-labelledby="ungrouped-heading" className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex items-center gap-3 border-b border-border px-4 py-3">
            <h3 id="ungrouped-heading" className="font-sans text-sm font-semibold text-muted-foreground">
              Cases not in a project
            </h3>
            <span className="text-xs text-muted-foreground">{caseCountLabel(ungrouped.length)}</span>
          </div>
          <CasesList clientId={clientId} cases={ungrouped} />
        </section>
      ) : null}
    </div>
  )
}
