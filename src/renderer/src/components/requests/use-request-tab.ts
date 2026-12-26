// State of one Requests tab: the draft, the saved request behind it, sending and saving.
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { translate } from '@/i18n/i18n'
import { buildRequestMessage } from '../../../../shared/request-message'
import { unreadableSecretsUsed } from '../../../../shared/request-secret-variables'
import { applyRequestVariables } from '../../../../shared/request-variables'
import type { RequestSendResult, SavedRequest } from '../../../../shared/requests-types'
import {
  draftFromSaved,
  draftParts,
  isDraftDirty,
  newRequestDraft,
  savedRequestInput,
  type RequestDraft
} from './request-draft'
import {
  readRequestTabSession,
  takePendingRequestResponse,
  writeRequestTabSession
} from './request-tab-session'

type Args = {
  fileId: string
  worktreeId: string
  requestId: string | undefined
  projectId: string | null
  savedRequests: readonly SavedRequest[]
  savedLoaded: boolean
  variables: Readonly<Record<string, string>>
  /** The variables without secrets, so history keeps their placeholders. */
  historyVariables: Readonly<Record<string, string>>
  unreadableSecrets?: readonly string[]
  /** Runs after every send, e.g. to apply the request's captures. */
  onResponse?: (result: RequestSendResult, draft: RequestDraft) => void
}

function failedResult(error: unknown): RequestSendResult {
  return {
    status: 0,
    statusText: '',
    durationMs: 0,
    sizeBytes: 0,
    headers: [],
    body: { text: '', truncated: false },
    error: error instanceof Error ? error.message : String(error)
  }
}

export function useRequestTab(args: Args) {
  const { fileId, worktreeId, requestId, projectId } = args
  const updateProjectToolTab = useAppStore((s) => s.updateProjectToolTab)
  const autoSend = useAppStore((s) => {
    const toolTab = s.openFiles.find((file) => file.id === fileId)?.toolTab
    return toolTab?.kind === 'requests' && toolTab.autoSend === true
  })
  const [session] = useState(() => readRequestTabSession(fileId))
  const [draft, setDraft] = useState<RequestDraft>(() => session?.draft ?? newRequestDraft())
  const [loadedRequestId, setLoadedRequestId] = useState(session?.loadedRequestId ?? null)
  const [response, setResponse] = useState(session?.response ?? null)
  const [cleanDraft, setCleanDraft] = useState(session?.cleanDraft ?? null)
  const [sending, setSending] = useState(false)
  const saved = requestId ? (args.savedRequests.find((r) => r.id === requestId) ?? null) : null

  const draftRef = useRef(draft)
  draftRef.current = draft
  const variablesRef = useRef(args.variables)
  variablesRef.current = args.variables
  const unreadableSecretsRef = useRef(args.unreadableSecrets)
  unreadableSecretsRef.current = args.unreadableSecrets
  const historyVariablesRef = useRef(args.historyVariables)
  historyVariablesRef.current = args.historyVariables
  const onResponseRef = useRef(args.onResponse)
  onResponseRef.current = args.onResponse
  const savedRef = useRef<SavedRequest | null>(null)
  const sendIdRef = useRef<string | null>(null)
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  // Load the saved request once, then follow outside edits (agents) while the draft is untouched.
  useEffect(() => {
    if (!saved) {
      return
    }
    const previous = savedRef.current
    if (loadedRequestId !== saved.id) {
      setDraft(draftFromSaved(saved))
      setLoadedRequestId(saved.id)
      setResponse(null)
    } else if (
      previous &&
      previous.updatedAt !== saved.updatedAt &&
      !isDraftDirty(draftRef.current, previous)
    ) {
      setDraft(draftFromSaved(saved))
    }
    savedRef.current = saved
    const pending = takePendingRequestResponse(fileId)
    if (pending) {
      setResponse(pending)
    }
  }, [saved, loadedRequestId, fileId])

  useEffect(() => {
    writeRequestTabSession(fileId, { draft, loadedRequestId, response, cleanDraft })
  }, [fileId, draft, loadedRequestId, response, cleanDraft])

  const savedName = saved?.name
  useEffect(() => {
    if (savedName) {
      updateProjectToolTab(fileId, { label: savedName })
    }
  }, [fileId, savedName, updateProjectToolTab])

  const send = useCallback(async (): Promise<void> => {
    const current = draftRef.current
    if (sendIdRef.current || !current.urlText.trim()) {
      return
    }
    const sendId = crypto.randomUUID()
    sendIdRef.current = sendId
    setSending(true)
    let result: RequestSendResult
    try {
      const unreadable = unreadableSecretsUsed(draftParts(current), unreadableSecretsRef.current)
      if (unreadable.length > 0) {
        throw new Error(
          translate(
            'auto.components.requests.useRequestTab.unreadableSecrets',
            'Not sent: Muster could not decrypt {{value0}}. Restart Muster and allow keychain access, or enter the value again.',
            { value0: unreadable.join(', ') }
          )
        )
      }
      result = await window.api.requests.send({
        sendId,
        worktreeId,
        projectId,
        requestId: savedRef.current?.id ?? null,
        ...applyRequestVariables(draftParts(current), variablesRef.current),
        historyUrl: buildRequestMessage(
          applyRequestVariables(draftParts(current), historyVariablesRef.current)
        ).url
      })
    } catch (error) {
      result = failedResult(error)
    }
    onResponseRef.current?.(result, current)
    sendIdRef.current = null
    if (mountedRef.current) {
      setResponse(result)
      setCleanDraft(current)
      setSending(false)
    } else {
      // The tab was hidden mid-send; keep the answer for when it comes back.
      const latest = readRequestTabSession(fileId)
      if (latest) {
        writeRequestTabSession(fileId, { ...latest, response: result, cleanDraft: current })
      }
    }
  }, [fileId, worktreeId, projectId])

  const cancel = useCallback((): void => {
    if (sendIdRef.current) {
      void window.api.requests.cancel(sendIdRef.current)
    }
  }, [])

  const save = useCallback(async (): Promise<void> => {
    if (!projectId) {
      return
    }
    const input = savedRequestInput(draftRef.current, projectId, savedRef.current, Date.now())
    const result = await window.api.projectToolData.save(projectId, 'requests', input)
    if (!result.ok) {
      toast.error(result.message)
      return
    }
    savedRef.current = result.value
    setLoadedRequestId(result.value.id)
    setDraft((current) => ({ ...current, name: result.value.name }))
    updateProjectToolTab(fileId, { requestId: result.value.id, label: result.value.name })
  }, [fileId, projectId, updateProjectToolTab])

  useEffect(() => {
    if (!autoSend) {
      return
    }
    if (requestId && loadedRequestId !== requestId) {
      // Still loading; or the list loaded without it, so there is nothing to send.
      if (args.savedLoaded && !saved) {
        updateProjectToolTab(fileId, { autoSend: false })
      }
      return
    }
    updateProjectToolTab(fileId, { autoSend: false })
    void send()
  }, [
    autoSend,
    requestId,
    loadedRequestId,
    args.savedLoaded,
    saved,
    fileId,
    send,
    updateProjectToolTab
  ])

  const baseline = saved ?? (loadedRequestId ? savedRef.current : null)
  return {
    draft,
    setDraft,
    saved,
    response,
    sending,
    dirty: isDraftDirty(draft, baseline),
    blank: !requestId && !isDraftDirty(draft, null),
    /** Replacing the draft loses nothing the user typed. */
    reusable: !isDraftDirty(draft, baseline) || draft === cleanDraft,
    /** Shows another request in place, dropping the old response and saved link. */
    replaceDraft: (next: RequestDraft): void => {
      setDraft(next)
      setCleanDraft(next)
      setResponse(null)
      setLoadedRequestId(null)
    },
    send,
    cancel,
    save
  }
}
