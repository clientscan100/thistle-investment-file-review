'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export type ProjectFilterGroup = {
  clientName: string
  projects: { id: string; ref: string }[]
}

export function ProjectFilter({
  path,
  params,
  value,
  currentLabel,
  groups,
  unknown,
}: {
  path: string
  /** Search, status and sort settings to keep when the project changes. */
  params: Record<string, string | undefined>
  /** `all`, `none` or a project id. */
  value: string
  currentLabel: string
  groups: ProjectFilterGroup[]
  /** The address names a project this company does not have. */
  unknown: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function onChange(next: string) {
    const search = new URLSearchParams()
    for (const [key, val] of Object.entries(params)) {
      if (val) search.set(key, val)
    }
    if (next !== 'all') search.set('project', next)
    const query = search.toString()
    startTransition(() => router.replace(query ? `${path}?${query}` : path))
  }

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label="Filter cases by project" aria-busy={pending} className="w-full bg-card sm:w-72">
        <SelectValue>{currentLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All projects</SelectItem>
        <SelectItem value="none">No project</SelectItem>
        {unknown ? <SelectItem value={value}>Project not found</SelectItem> : null}
        {groups.length > 0 ? <SelectSeparator /> : null}
        {groups.map((group) => (
          <SelectGroup key={group.clientName}>
            <SelectLabel>{group.clientName}</SelectLabel>
            {group.projects.map((project) => (
              <SelectItem key={project.id} value={project.id}>
                {project.ref}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}
