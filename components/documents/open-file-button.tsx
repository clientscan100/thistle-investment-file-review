'use client'

import { FileText } from 'lucide-react'
import { useDocumentViewer } from '@/components/documents/document-viewer'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

/** Must sit inside a DocumentViewerProvider, which owns the file dialog. */
export function OpenFileButton() {
  const viewer = useDocumentViewer()
  if (!viewer) return null
  return (
    <Button variant="outline" disabled={viewer.opening} onClick={() => viewer.open()}>
      {viewer.opening ? <Spinner /> : <FileText aria-hidden="true" />}
      Open file
    </Button>
  )
}
