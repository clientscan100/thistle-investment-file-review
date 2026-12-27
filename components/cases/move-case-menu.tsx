'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { FolderInput } from 'lucide-react'
import { toast } from 'sonner'
import { Hint } from '@/components/iaat/hint'
import type { ProjectOption } from '@/components/cases/case-form-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Spinner } from '@/components/ui/spinner'
import { moveCase } from '@/app/actions/cases'

const NO_PROJECT = 'none'

export function MoveCaseMenu({
  caseId,
  caseRef,
  projectId,
  projects,
}: {
  caseId: string
  caseRef: string
  projectId: string | null
  projects: ProjectOption[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function onMove(value: string) {
    const target = value === NO_PROJECT ? null : value
    if (target === projectId) return
    const targetName = target ? projects.find((p) => p.id === target)?.project_ref : null
    startTransition(async () => {
      const result = await moveCase(caseId, target)
      if (!result.ok) return void toast.error(result.error)
      toast.success(targetName ? `Moved to ${targetName}` : 'Moved out of its project')
      router.refresh()
    })
  }

  return (
    <DropdownMenu>
      <Hint label="Move this case to a project, or out of its project">
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" disabled={pending} aria-label={`Move case ${caseRef} to a project`}>
            {pending ? <Spinner /> : <FolderInput aria-hidden="true" />}
          </Button>
        </DropdownMenuTrigger>
      </Hint>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Move to project</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {projects.length ? (
          <DropdownMenuRadioGroup value={projectId ?? NO_PROJECT} onValueChange={onMove}>
            <DropdownMenuRadioItem value={NO_PROJECT}>Not in a project</DropdownMenuRadioItem>
            {projects.map((p) => (
              <DropdownMenuRadioItem key={p.id} value={p.id}>
                <span className="truncate">{p.project_ref}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        ) : (
          <DropdownMenuItem disabled>No projects yet. Use Add project first.</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
