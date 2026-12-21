'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Spinner } from '@/components/ui/spinner'
import { createClient } from '@/lib/supabase/client'
import { ACCEPT_ATTRIBUTE, isAllowedMimeType, MAX_UPLOAD_BYTES } from '@/lib/documents/constants'
import { recordUploadedDocument } from '@/app/actions/documents'
import { cn } from '@/lib/utils'

function safeFileName(name: string) {
  return name.normalize('NFKD').replace(/[^\w.-]+/g, '_').slice(-120) || 'document'
}

export function DocumentUploader({ clientId, caseId, companyId }: { clientId: string; caseId: string; companyId: string }) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState<string | null>(null)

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
    const supabase = createClient()
    const path = `${companyId}/${clientId}/${caseId}/${crypto.randomUUID()}-${safeFileName(file.name)}`
    const { error: uploadError } = await supabase.storage
      .from('client-documents')
      .upload(path, file, { contentType: file.type, upsert: false })
    if (uploadError) {
      toast.error(`${file.name}: upload failed. Please try again.`)
      return
    }

    const result = await recordUploadedDocument({
      clientId,
      caseId,
      name: file.name.slice(0, 255),
      storagePath: path,
      mimeType: file.type as never,
      sizeBytes: file.size,
    })
    if (!result.ok) {
      toast.error(`${file.name}: ${result.error}`)
      return
    }
    router.refresh()

    // Fire the read; the list polls for the result. Reading a long document can take a few minutes.
    void fetch(`/api/documents/${result.data!.id}/extract`, { method: 'POST' }).then(() => router.refresh())
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return
    try {
      for (const file of Array.from(files).slice(0, 10)) await uploadOne(file)
    } finally {
      setUploading(null)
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
        'flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors',
        dragging ? 'border-brand bg-brand-muted' : 'border-border bg-card',
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-brand-muted text-brand">
        {uploading ? <Spinner /> : <Upload className="size-5" aria-hidden="true" />}
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium" aria-live="polite">
          {uploading ? `Uploading ${uploading}…` : 'Drop files here, or'}
        </p>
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
    </div>
  )
}
