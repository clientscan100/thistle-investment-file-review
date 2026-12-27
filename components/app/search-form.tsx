'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'

export function SearchForm({
  path,
  label,
  placeholder,
  initialQuery,
}: {
  path: string
  label: string
  placeholder: string
  initialQuery: string
}) {
  const router = useRouter()
  const current = useSearchParams()
  const [query, setQuery] = useState(initialQuery)
  const [pending, startTransition] = useTransition()

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    const term = query.trim()
    const params = new URLSearchParams(current.toString())
    if (term) params.set('q', term)
    else params.delete('q')
    const search = params.toString()
    startTransition(() => router.replace(search ? `${path}?${search}` : path))
  }

  return (
    <form role="search" onSubmit={onSubmit} className="relative max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        type="search"
        aria-label={label}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={placeholder}
        className="bg-card pl-9"
        aria-busy={pending}
      />
    </form>
  )
}
