// Requests tab: a small HTTP client per project, with saved requests, history and environments.
import type React from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { parseCurlCommand, requestToCurl } from '../../../../shared/request-curl'
import { buildRequestMessage } from '../../../../shared/request-message'
import {
  applyRequestVariables,
  unresolvedRequestVariables
} from '../../../../shared/request-variables'
import type {
  RequestHistoryEntry,
  RequestSendResult,
  SavedRequest
} from '../../../../shared/requests-types'
import {
  draftFromParts,
  draftParts,
  isDraftDirty,
  newRequestDraft,
  requestDisplayName,
  withQueryParams,
  withUrlText,
  type RequestDraft
} from './request-draft'
import { exportRequestToWorkspace, requestHttpFileContent } from './request-http-export'
import { importHttpFileIntoProject } from './request-http-import-action'
import { RequestCaptureResult } from './RequestCaptureResult'
import {
  applyCapturedValues,
  evaluateCaptures,
  type CaptureOutcome
} from '../../../../shared/request-captures'
import {
  findReusableRequestTab,
  ACTIVE_ENVIRONMENT_EVENT,
  readActiveEnvironmentId,
  writeActiveEnvironmentId,
  writeRequestTabSession
} from './request-tab-session'
import { RequestEditorPanels } from './RequestEditorPanels'
import { applySoapStarter } from './soap-request-template'
import { RequestEnvironmentPicker } from './RequestEnvironmentPicker'
import { RequestResponsePanel } from './RequestResponsePanel'
import { RequestSidebar } from './RequestSidebar'
import { RequestUrlBar } from './RequestUrlBar'
import { RequestVariablesContext } from './request-variables-context'
import { defaultProjectToolTabLabel } from '@/store/slices/project-tool-tab-files'
import {
  hideSecretVariables,
  SECRET_VARIABLE_MASK,
  secretVariableNames
} from '../../../../shared/request-secret-variables'
import { useProjectToolRecords, useRequestsProjectId } from './use-request-project'
import { useRequestTab } from './use-request-tab'

export type RequestsTabProps = {
  fileId: string
  worktreeId: string
  requestId?: string
}

const isMac = typeof navigator !== 'undefined' && navigator.userAgent.includes('Mac')

export default function RequestsTab({
  fileId,
  worktreeId,
  requestId
}: RequestsTabProps): React.JSX.Element {
  const projectId = useRequestsProjectId(worktreeId)
  const savedRequests = useProjectToolRecords(projectId, 'requests')
  const requestFolders = useProjectToolRecords(projectId, 'request-folders')
  const history = useProjectToolRecords(projectId, 'request-history')
  const environments = useProjectToolRecords(projectId, 'request-environments')
  const [environmentId, setEnvironmentId] = useState(() => readActiveEnvironmentId(projectId))
  useEffect(() => {
    setEnvironmentId(readActiveEnvironmentId(projectId))
    const follow = (event: Event): void => {
      const detail = (event as CustomEvent<{ projectId: string; id: string | null }>).detail
      if (detail.projectId === projectId) {
        setEnvironmentId(detail.id)
      }
    }
    window.addEventListener(ACTIVE_ENVIRONMENT_EVENT, follow)
    return () => window.removeEventListener(ACTIVE_ENVIRONMENT_EVENT, follow)
  }, [projectId])
  const environment = environments.records.find((e) => e.id === environmentId) ?? null
  const variables = useMemo(() => environment?.variables ?? {}, [environment])
  const secretNames = useMemo(() => secretVariableNames(environment?.secretNames), [environment])
  const shownVariables = useMemo(
    () => hideSecretVariables(variables, secretNames, SECRET_VARIABLE_MASK),
    [variables, secretNames]
  )
  const historyVariables = useMemo(
    () => hideSecretVariables(variables, secretNames, null),
    [variables, secretNames]
  )
  const openRequestTab = useAppStore((s) => s.openRequestTab)
  const updateProjectToolTab = useAppStore((s) => s.updateProjectToolTab)
  const [captured, setCaptured] = useState<CaptureOutcome[]>([])
  const applyCaptures = (result: RequestSendResult, sent: RequestDraft): void => {
    const outcomes = result.error
      ? []
      : evaluateCaptures(sent.captures, { headers: result.headers, text: result.body.text })
    setCaptured(outcomes)
    const next = environment ? applyCapturedValues(environment.variables, outcomes) : null
    if (environment && next && projectId) {
      void window.api.projectToolData
        .save(projectId, 'request-environments', { ...environment, variables: next })
        .then((saved) => {
          if (!saved.ok) {
            toast.error(saved.message)
          }
        })
    }
  }
  const tab = useRequestTab({
    fileId,
    worktreeId,
    requestId,
    projectId,
    savedRequests: savedRequests.records,
    savedLoaded: savedRequests.loaded,
    variables,
    historyVariables,
    unreadableSecrets: environment?.unreadableSecrets,
    onResponse: applyCaptures
  })
  const { draft, setDraft } = tab
  const unresolved = useMemo(
    () => (environment ? unresolvedRequestVariables(draftParts(draft), variables) : []),
    [draft, variables, environment]
  )

  const chooseEnvironment = (id: string | null): void => {
    setEnvironmentId(id)
    writeActiveEnvironmentId(projectId, id)
  }

  const canReuseTab = tab.blank || tab.reusable

  const openSaved = useCallback(
    (request: SavedRequest): void => {
      const openElsewhere = useAppStore
        .getState()
        .openFiles.some(
          (f) =>
            f.id !== fileId &&
            f.worktreeId === worktreeId &&
            f.toolTab?.kind === 'requests' &&
            f.toolTab.requestId === request.id
        )
      if (request.id === requestId) {
        return
      }
      if (!openElsewhere && canReuseTab) {
        updateProjectToolTab(fileId, { requestId: request.id, label: request.name })
      } else {
        openRequestTab(worktreeId, { requestId: request.id })
      }
    },
    [canReuseTab, requestId, fileId, worktreeId, openRequestTab, updateProjectToolTab]
  )

  const openHistory = (entry: RequestHistoryEntry): void => {
    const savedEntry = entry.requestId
      ? savedRequests.records.find((request) => request.id === entry.requestId)
      : null
    if (savedEntry && savedEntry.id !== requestId) {
      openSaved(savedEntry)
      return
    }
    if (savedEntry) {
      // A run of this tab's own request: show that URL, keeping its headers and body.
      setDraft((current) => withUrlText({ ...current, method: entry.method }, entry.url))
      return
    }
    const next = withUrlText({ ...newRequestDraft(), method: entry.method }, entry.url)
    // Why: a run loads into this tab unless that would throw away unsaved edits.
    if (canReuseTab || !tab.dirty) {
      if (requestId) {
        updateProjectToolTab(fileId, {
          requestId: null,
          label: defaultProjectToolTabLabel('requests')
        })
      }
      tab.replaceDraft(next)
      return
    }
    const session = { draft: next, loadedRequestId: null, response: null, cleanDraft: next }
    const reuseId = findReusableRequestTab(
      useAppStore.getState().openFiles,
      worktreeId,
      fileId,
      (draft) => !isDraftDirty(draft, null)
    )
    if (reuseId) {
      writeRequestTabSession(reuseId, session)
      openRequestTab(worktreeId, { fileId: reuseId })
      return
    }
    writeRequestTabSession(openRequestTab(worktreeId), session)
  }

  const rename = async (request: SavedRequest, name: string): Promise<void> => {
    if (!projectId) {
      return
    }
    const result = await window.api.projectToolData.save(projectId, 'requests', {
      ...request,
      name,
      updatedAt: Date.now()
    })
    if (!result.ok) {
      toast.error(result.message)
    } else if (request.id === tab.saved?.id) {
      setDraft((current) => ({ ...current, name }))
    }
  }

  const remove = async (request: SavedRequest): Promise<void> => {
    if (projectId) {
      const result = await window.api.projectToolData.delete(projectId, 'requests', request.id)
      if (!result.ok) {
        toast.error(result.message)
      }
    }
  }

  const importHttp = async (): Promise<void> => {
    if (projectId) {
      await importHttpFileIntoProject({ projectId, existing: savedRequests.records, environment })
    }
  }

  const copyCurl = async (): Promise<void> => {
    const message = buildRequestMessage(applyRequestVariables(draftParts(draft), variables))
    await window.api.ui.writeClipboardText(requestToCurl(message))
    toast.success(translate('auto.components.requests.RequestsTab.copiedCurl', 'Copied as cURL'))
  }

  const pasteCurl = async (): Promise<void> => {
    const parsed = parseCurlCommand(await window.api.ui.readClipboardText())
    if (!parsed) {
      toast.error(
        translate(
          'auto.components.requests.RequestsTab.noCurl',
          'The clipboard has no curl command.'
        )
      )
      return
    }
    setDraft((current) => draftFromParts(parsed, current.name))
  }

  const exportHttp = async (): Promise<void> => {
    const name = requestDisplayName(draft) || 'request'
    try {
      const path = await exportRequestToWorkspace(
        worktreeId,
        name,
        requestHttpFileContent(
          name,
          draftParts(draft),
          hideSecretVariables(variables, secretNames, '')
        )
      )
      toast.success(
        translate('auto.components.requests.RequestsTab.exported', 'Saved {{value0}}', {
          value0: path
        })
      )
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  const onKeyDown = (event: React.KeyboardEvent): void => {
    if (!(isMac ? event.metaKey : event.ctrlKey)) {
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      void tab.send()
    } else if (event.key.toLowerCase() === 's' && !event.shiftKey) {
      event.preventDefault()
      event.stopPropagation()
      void tab.save()
    }
  }

  return (
    <RequestVariablesContext.Provider value={shownVariables}>
      <div
        className="flex h-full min-h-0 bg-editor-surface"
        data-testid="requests-tab"
        data-file-id={fileId}
        data-request-id={requestId}
        onKeyDown={onKeyDown}
      >
        <RequestSidebar
          projectId={projectId}
          saved={savedRequests.records}
          folders={requestFolders.records}
          onImportHttp={() => void importHttp()}
          history={history.records}
          currentRequestId={tab.saved?.id ?? null}
          onOpenSaved={openSaved}
          onOpenHistory={openHistory}
          onRename={(request, name) => void rename(request, name)}
          onDelete={(request) => void remove(request)}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-3 p-3">
          <RequestUrlBar
            method={draft.method}
            urlText={draft.urlText}
            sending={tab.sending}
            dirty={tab.dirty}
            canSave={projectId !== null}
            onMethodChange={(method) => setDraft((current) => ({ ...current, method }))}
            onUrlChange={(urlText) => setDraft((current) => withUrlText(current, urlText))}
            onSend={() => void tab.send()}
            onCancel={tab.cancel}
            onSave={() => void tab.save()}
            onCopyCurl={() => void copyCurl()}
            onPasteCurl={() => void pasteCurl()}
            onExportHttp={() => void exportHttp()}
            environmentPicker={
              <RequestEnvironmentPicker
                projectId={projectId}
                environments={environments.records}
                activeId={environment?.id ?? null}
                onActiveChange={chooseEnvironment}
              />
            }
          />
          {unresolved.length > 0 ? (
            <p className="-mt-1 text-xs text-status-attention">
              {translate(
                'auto.components.requests.RequestsTab.unresolved',
                'Not set in {{value0}}: {{value1}}',
                { value0: environment?.name ?? '', value1: unresolved.join(', ') }
              )}
            </p>
          ) : null}
          <div className="flex max-h-[45%] min-h-36 flex-col">
            <RequestEditorPanels
              draft={draft}
              onQueryParamsChange={(rows) => setDraft((current) => withQueryParams(current, rows))}
              onHeadersChange={(headers) => setDraft((current) => ({ ...current, headers }))}
              onBodyChange={(body) => setDraft((current) => ({ ...current, body }))}
              onSoapStarter={() => setDraft(applySoapStarter)}
              onCapturesChange={(captures) => setDraft((current) => ({ ...current, captures }))}
            />
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-2 border-t border-border pt-3">
            <RequestCaptureResult
              outcomes={captured}
              secretNames={secretNames}
              environmentName={environment?.name ?? null}
            />
            <RequestResponsePanel
              sessionKey={fileId}
              response={tab.response}
              sending={tab.sending}
              onCancel={tab.cancel}
            />
          </div>
        </div>
      </div>
    </RequestVariablesContext.Provider>
  )
}
