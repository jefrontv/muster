// Writes a request into the workspace as a .http file, through the same file path editor saves use (SSH included).
import { useAppStore } from '@/store'
import {
  getEditorFileOperationContext,
  captureEditorFileOperationProvenance
} from '@/lib/editor-file-operation-owner'
import { detectLanguage } from '@/lib/language-detect'
import { joinPath } from '@/lib/path'
import {
  createRuntimePath,
  runtimePathExists,
  writeRuntimeFile
} from '@/runtime/runtime-file-client'
import { httpFileName, requestsToHttpFile } from '../../../../shared/request-http-file'
import { buildRequestMessage } from '../../../../shared/request-message'
import { requestVariableNames } from '../../../../shared/request-variables'
import { parseWorkspaceKey } from '../../../../shared/workspace-scope'
import type { RequestParts } from './request-draft'

const MAX_NAME_ATTEMPTS = 50

export function requestHttpFileContent(
  name: string,
  parts: RequestParts,
  variables: Readonly<Record<string, string>>
): string {
  const used = requestVariableNames(parts)
    .filter((variable) => Object.prototype.hasOwnProperty.call(variables, variable))
    .map((variable): [string, string] => [variable, variables[variable]])
  return requestsToHttpFile([{ name, message: buildRequestMessage(parts) }], used)
}

function workspaceRoot(worktreeId: string): string | null {
  const state = useAppStore.getState()
  const known = state.getKnownWorktreeById(worktreeId)
  if (known?.path) {
    return known.path
  }
  const scope = parseWorkspaceKey(worktreeId)
  return scope?.type === 'folder'
    ? (state.folderWorkspaces.find((w) => w.id === scope.folderWorkspaceId)?.folderPath ?? null)
    : null
}

/** Picks a free name in the workspace root, writes the file and opens it. Returns its relative path. */
export async function exportRequestToWorkspace(
  worktreeId: string,
  name: string,
  content: string
): Promise<string> {
  const root = workspaceRoot(worktreeId)
  if (!root) {
    throw new Error('This workspace has no folder to save into.')
  }
  const state = useAppStore.getState()
  const operationProvenance = captureEditorFileOperationProvenance(
    state,
    worktreeId,
    undefined,
    false
  )
  const context = getEditorFileOperationContext(state, { worktreeId, operationProvenance }, root)
  const base = httpFileName(name)
  for (let attempt = 1; attempt <= MAX_NAME_ATTEMPTS; attempt += 1) {
    const fileName = attempt === 1 ? base : base.replace(/\.http$/, `-${attempt}.http`)
    const filePath = joinPath(root, fileName)
    if (await runtimePathExists(context, filePath)) {
      continue
    }
    await createRuntimePath(context, filePath, 'file')
    await writeRuntimeFile(context, filePath, content)
    useAppStore.getState().openFile(
      {
        filePath,
        relativePath: fileName,
        worktreeId,
        language: detectLanguage(fileName),
        mode: 'edit'
      },
      { preview: false }
    )
    return fileName
  }
  throw new Error(`Could not find a free name for ${base}.`)
}
