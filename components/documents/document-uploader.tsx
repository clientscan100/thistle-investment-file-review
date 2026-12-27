'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Spinner } from '@/components/ui/spinner'
import { createClient } from '@/lib/supabase/client'
import { ACCEPT_ATTRIBUTE, isAllowedMimeType, MAX_UPLOAD_BYTES } from '@/lib/documents/constants'
import { resultsHref } from '@/lib/documents/results-link'
import { isSameFileName, nextAvailableName } from '@/lib/documents/file-names'
import { deleteDocument, recordUploadedDocument } from '@/app/actions/documents'
import { UploadPromptDialog, type UploadChoice, type UploadPrompt } from '@/components/documents/upload-prompt-dialog'
import type { ExtractionStatus } from '@/components/documents/extraction-status-badge'
import { cn } from '@/lib/utils'

const MAX_FILES_PER_DROP = 25

function safeFileName(name: string) {
  return name.normalize('NFKD').replace(/[^\w.-]+/g, '_').slice(-120) || 'document'
}

export function DocumentUploader({
  clientId,
  caseId,
  companyId,
  statuses,
}: {
  clientId: string
  caseId: string
  companyId: string
  statuses: Record<string, ExtractionStatus>
}) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState<string | null>(null)
  const [batch, setBatch] = useState<{ current: number; total: number } | null>(null)
  const [prompt, setPrompt] = useState<UploadPrompt | null>(null)
  const [promptOpen, setPromptOpen] = useState(false)
  const answerRef = useRef<((choice: UploadChoice) => void) | null>(null)
  const busyRef = useRef(false)
  const [awaiting, setAwaiting] = useState<string[]>([])

  const allRead = awaiting.length > 0 && awaiting.every((id) => statuses[id] === 'done' || statuses[id] === 'failed')

  // Only files uploaded from this screen open their results, and only if the person is still here.
  // A single file opens straight away; a batch stays on the case page and offers a link instead.
  useEffect(() => {
    if (!allRead || uploading) return
    const ids = awaiting
    setAwaiting([])
    const href = resultsHref(`/dashboard/clients/${clientId}/cases/${caseId}`, ids[0], ids)
    if (ids.length === 1) {
      router.push(href)
      return
    }
    const failed = ids.filter((id) => statuses[id] === 'failed').length
    toast.success(`Finished reading ${ids.length} documents`, {
      description: failed > 0 ? `${failed} could not be read. Use Retry on those documents.` : undefined,
      duration: 15000,
      action: { label: 'Review results', onClick: () => router.push(href) },
    })
  }, [allRead, uploading, awaiting, statuses, clientId, caseId, router])

  function ask(next: UploadPrompt) {
    setPrompt(next)
    setPromptOpen(true)
    return new Promise<UploadChoice>((resolve) => {
      answerRef.current = resolve
    })
  }

  function answer(choice: UploadChoice) {
    setPromptOpen(false)
    answerRef.current?.(choice)
    answerRef.current = null
  }

  /** Browsers report a locked or changed file as a network error on upload, so read it first to tell the two apart. */
  async function readFile(file: File) {
    for (;;) {
      try {
        return await file.arrayBuffer()
      } catch (error) {
        console.warn('[upload] file could not be read', error)
        if ((await ask({ kind: 'unreadable', fileName: file.name })) !== 'retry') return null
      }
    }
  }

  async function uploadOne(file: File) {
    if (!isAllowedMimeType(file.type)) {
      toast.error(`${file.name}: use PDF, Word (.docx), image or text files.`)
      return
    }
    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      toast.error(`${file.name}: files must be under 25 MB.`)
      return
    }

    setUploading(file.name)
    const contents = await readFile(file)
    if (!contents) return

    const supabase = createClient()
    const { data: existing, error: existingError } = await supabase
      .from('client_documents')
      .select('id, name, size_bytes, created_at')
      .eq('case_id', caseId)
      .order('created_at', { ascending: false })
    if (existingError) {
      toast.error(`${file.name}: could not check this case for existing files. Please try again.`)
      return
    }

    let name = file.name.slice(0, 255)
    let replaceId: string | null = null
    const duplicate = existing.find((d) => isSameFileName(d.name, name))
    if (duplicate) {
      const choice = await ask({
        kind: 'duplicate',
        fileName: name,
        fileSize: file.size,
        existingSize: duplicate.size_bytes,
        existingDate: duplicate.created_at,
      })
      if (choice === 'replace') replaceId = duplicate.id
      else if (choice === 'keep-both') name = nextAvailableName(name, existing.map((d) => d.name))
      else return
    }

    const path = `${companyId}/${clientId}/${caseId}/${crypto.randomUUID()}-${safeFileName(file.name)}`
    const { error: uploadError } = await supabase.storage
      .from('client-documents')
      .upload(path, new Blob([contents], { type: file.type }), { contentType: file.type, upsert: false })
    if (uploadError) {
      console.error('[upload] failed', uploadError.message)
      toast.error(`${file.name}: the upload did not finish. Check your connection and try again.`)
      return
    }

    const result = await recordUploadedDocument({
      clientId,
      caseId,
      name,
      storagePath: path,
      mimeType: file.type as never,
      sizeBytes: file.size,
    })
    if (!result.ok) {
      toast.error(`${file.name}: ${result.error}`)
      return
    }
    const documentId = result.data!.id
    setAwaiting((ids) => [...ids.filter((id) => id !== replaceId), documentId])
    if (replaceId) {
      const removed = await deleteDocument(replaceId)
      if (removed.ok) toast.success(`${name} replaced.`)
      else toast.error(`${name}: the new file was added, but the old one could not be removed.`)
    }
    router.refresh()

    // Fire the read; the list polls for the result. Reading a long document can take a few minutes.
    void fetch(`/api/documents/${documentId}/extract`, { method: 'POST' }).then(() => router.refresh())
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length || busyRef.current) return
    busyRef.current = true
    try {
      const all = Array.from(files)
      const skipped = all.slice(MAX_FILES_PER_DROP)
      if (skipped.length > 0) {
        toast.error(
          `Up to ${MAX_FILES_PER_DROP} files at a time. Not uploaded: ${skipped.map((f) => f.name).join(', ')}. Drop them again once these have uploaded.`,
          { duration: 15000 },
        )
      }
      const accepted = all.slice(0, MAX_FILES_PER_DROP)
      for (const [index, file] of accepted.entries()) {
        setBatch({ current: index + 1, total: accepted.length })
        await uploadOne(file)
      }
    } finally {
      busyRef.current = false
      setUploading(null)
      setBatch(null)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        void handleFiles(e.dataTransfer.files)
      }}
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-4 text-center transition-colors sm:flex-row sm:justify-start sm:gap-4 sm:text-left',
        dragging ? 'border-brand bg-brand-muted' : 'border-border bg-card',
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-brand-muted text-brand">
        {uploading ? <Spinner /> : <Upload className="size-5" aria-hidden="true" />}
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium" aria-live="polite">
          {uploading
            ? batch && batch.total > 1
              ? `Uploading ${batch.current} of ${batch.total} documents`
              : `Uploading ${uploading}…`
            : 'Drop files here, or'}
        </p>
        {uploading && batch && batch.total > 1 ? (
          <p className="max-w-md truncate text-xs text-muted-foreground">{uploading}</p>
        ) : null}
        {!uploading ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="text-sm font-medium text-brand underline underline-offset-4 hover:text-brand/80"
          >
            choose files to upload
          </button>
        ) : null}
        <p className="text-xs text-muted-foreground">PDF, Word, image or text. Up to 25 MB each.</p>
        <p role="status" className="text-sm text-brand empty:hidden">
          {awaiting.length > 0 && !uploading
            ? `Reading ${awaiting.length === 1 ? 'your document' : `${awaiting.length} documents`}. The results will open when ready.`
            : null}
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_ATTRIBUTE}
        className="sr-only"
        aria-label="Upload documents"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <UploadPromptDialog open={promptOpen} prompt={prompt} onChoose={answer} />
    </div>
  )
}
