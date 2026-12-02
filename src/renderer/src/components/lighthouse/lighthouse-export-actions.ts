// Toolbar actions for a finished run: open or save the report, export the overview, save it to Pages.
import { toast } from 'sonner'
import { absolutePathToFileUri } from '@/components/editor/markdown-internal-links'
import { translate } from '@/i18n/i18n'
import { getConnectionId } from '@/lib/connection-context'
import { useAppStore } from '@/store'
import { resolveRuntimePath } from '../../../../shared/cross-platform-path'
import type { LighthouseOverview } from '../../../../shared/lighthouse-overview-types'
import type { LighthouseNote, LighthouseSummary } from '../../../../shared/lighthouse-types'
import type { LighthouseExportInput } from '../../../../shared/lighthouse-export-content'
import { buildLighthouseOverviewHtml } from '../../../../shared/lighthouse-export-html'
import { buildLighthouseOverviewMarkdown } from '../../../../shared/lighthouse-export-markdown'
import { renderLighthouseMarkdownHtml } from './lighthouse-markdown-html'
import { formatLighthouseNoteTime } from './lighthouse-notes-context'
import { lighthouseExportFileName, lighthouseRunHost } from './lighthouse-runs'

export type LighthouseExportTarget = {
  projectId: string
  worktreeId: string
  /** Workspace root, local or remote; null when it has not loaded. */
  workspacePath: string | null
  overview: LighthouseOverview
  summary: LighthouseSummary | null
  notes: readonly LighthouseNote[]
}

/** Folder in the workspace that exported overviews go into. */
export const LIGHTHOUSE_EXPORT_FOLDER = 'lighthouse'

function exportInput(target: LighthouseExportTarget): LighthouseExportInput {
  return {
    overview: target.overview,
    summary: target.summary,
    notes: target.notes,
    t: translate,
    formatTime: formatLighthouseNoteTime
  }
}

function documentTitle(target: LighthouseExportTarget): string {
  const { run } = target.overview
  return translate(
    'auto.components.lighthouse.actions.documentTitle',
    'Lighthouse {{host}} {{date}}',
    {
      host: lighthouseRunHost(run.url),
      date: formatLighthouseNoteTime(run.finishedAt ?? run.startedAt)
    }
  )
}

const failed = (message: string): void => {
  toast.error(message)
}

export async function openLighthouseReportInBrowser(target: LighthouseExportTarget): Promise<void> {
  const { run } = target.overview
  const result = await window.api.lighthouse.reportPath(target.projectId, run.id, 'html')
  if (!result.ok) {
    failed(result.message)
    return
  }
  useAppStore.getState().createBrowserTab(target.worktreeId, absolutePathToFileUri(result.value), {
    title: documentTitle(target),
    activate: true
  })
}

export async function saveLighthouseReportToProject(target: LighthouseExportTarget): Promise<void> {
  const result = await window.api.lighthouse.saveReportToProject(
    target.projectId,
    target.overview.run.id,
    target.worktreeId
  )
  if (!result.ok) {
    failed(result.message)
    return
  }
  toast.success(
    translate('auto.components.lighthouse.actions.reportSaved', 'Report saved to the project'),
    { description: result.value.join('\n') }
  )
}

/** Writes the HTML overview into the workspace, so SSH and folder workspaces work the same. */
export async function exportLighthouseHtml(target: LighthouseExportTarget): Promise<string | null> {
  if (!target.workspacePath) {
    failed(
      translate(
        'auto.components.lighthouse.actions.noWorkspace',
        'The workspace folder is not available.'
      )
    )
    return null
  }
  const connectionId = getConnectionId(target.worktreeId) ?? undefined
  const folder = resolveRuntimePath(target.workspacePath, LIGHTHOUSE_EXPORT_FOLDER)
  const filePath = resolveRuntimePath(folder, lighthouseExportFileName(target.overview.run, 'html'))
  try {
    await window.api.fs.createDir({ dirPath: folder, connectionId }).catch(() => undefined)
    await window.api.fs.writeFile({
      filePath,
      content: buildLighthouseOverviewHtml(exportInput(target), renderLighthouseMarkdownHtml),
      connectionId
    })
  } catch (error) {
    failed(error instanceof Error ? error.message : String(error))
    return null
  }
  toast.success(translate('auto.components.lighthouse.actions.htmlExported', 'Overview exported'), {
    description: filePath,
    // The browser tab runs on this computer, so only a local file can open in it.
    ...(connectionId
      ? {}
      : {
          action: {
            label: translate('auto.components.lighthouse.actions.open', 'Open'),
            onClick: () =>
              useAppStore
                .getState()
                .createBrowserTab(target.worktreeId, absolutePathToFileUri(filePath), {
                  title: documentTitle(target),
                  activate: true
                })
          }
        })
  })
  return filePath
}

export async function exportLighthousePdf(target: LighthouseExportTarget): Promise<void> {
  const result = await window.api.export.htmlToPdf({
    html: buildLighthouseOverviewHtml(exportInput(target), renderLighthouseMarkdownHtml),
    title: documentTitle(target)
  })
  if (result.success) {
    toast.success(translate('auto.components.lighthouse.actions.pdfExported', 'PDF saved'), {
      description: result.filePath
    })
  } else if (!result.cancelled) {
    failed(
      result.error ??
        translate('auto.components.lighthouse.actions.pdfFailed', 'Could not make the PDF.')
    )
  }
}

export async function saveLighthouseToPages(target: LighthouseExportTarget): Promise<void> {
  const result = await window.api.projectPages.create(target.projectId, {
    title: documentTitle(target),
    markdown: buildLighthouseOverviewMarkdown(exportInput(target))
  })
  if (!result.ok) {
    failed(result.message)
    return
  }
  const pageId = result.value.meta.id
  toast.success(translate('auto.components.lighthouse.actions.pageSaved', 'Saved to Pages'), {
    action: {
      label: translate('auto.components.lighthouse.actions.open', 'Open'),
      onClick: () =>
        useAppStore.getState().openProjectPagesTab(target.worktreeId, target.projectId, pageId)
    }
  })
}
