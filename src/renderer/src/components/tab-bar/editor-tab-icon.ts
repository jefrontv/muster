import type React from 'react'
import {
  ClipboardCheck,
  Eye,
  FileText,
  Gauge,
  GitCompareArrows,
  ListChecks,
  Send
} from 'lucide-react'
import { getFileTypeIcon } from '@/lib/file-type-icons'
import type { OpenFile } from '@/store/slices/editor'

type TabIcon = React.ComponentType<{ className?: string }>

/** Leading icon for an editor tab: the view kind for special tabs, else the file type. */
export function getEditorTabIcon(file: Pick<OpenFile, 'mode' | 'filePath'>): TabIcon {
  switch (file.mode) {
    case 'check-details':
      return ListChecks
    case 'plan-review':
      return ClipboardCheck
    case 'project-pages':
      return FileText
    case 'requests':
      return Send
    case 'lighthouse':
      return Gauge
    case 'diff':
      return GitCompareArrows
    case 'markdown-preview':
      return Eye
    case 'edit':
    case 'conflict-review':
      return getFileTypeIcon(file.filePath)
  }
}
