// "Import .http file": picks a file, saves its requests into a folder named after it, and fills in its variables.
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { parseHttpFile, planHttpImport } from '../../../../shared/request-http-import'
import type { RequestEnvironment, SavedRequest } from '../../../../shared/requests-types'
import { writeActiveEnvironmentId } from './request-tab-session'

function pickHttpFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.http,.rest,text/plain'
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true })
    input.addEventListener('cancel', () => resolve(null), { once: true })
    input.click()
  })
}

/** Variables only fill gaps, so an import never overwrites a value (or a secret) already set. */
async function importVariables(
  projectId: string,
  variables: Record<string, string>,
  environment: RequestEnvironment | null,
  fallbackName: string
): Promise<void> {
  const filled = Object.entries(variables).filter(([, value]) => value !== '')
  if (filled.length === 0) {
    return
  }
  const current = environment?.variables ?? {}
  const next = { ...current }
  for (const [name, value] of filled) {
    if (!next[name] && !environment?.unreadableSecrets?.includes(name)) {
      next[name] = value
    }
  }
  const result = await window.api.projectToolData.save(projectId, 'request-environments', {
    ...(environment ?? { projectId, name: fallbackName }),
    variables: next
  })
  if (!result.ok) {
    toast.error(result.message)
  } else if (!environment) {
    writeActiveEnvironmentId(projectId, result.value.id)
  }
}

export async function importHttpFileIntoProject(args: {
  projectId: string
  existing: readonly SavedRequest[]
  environment: RequestEnvironment | null
}): Promise<void> {
  const file = await pickHttpFile()
  if (!file) {
    return
  }
  const parsed = parseHttpFile(await file.text())
  if (parsed.requests.length === 0) {
    toast.error(
      translate(
        'auto.components.requests.RequestHttpImport.none',
        'No requests found in {{value0}}.',
        {
          value0: file.name
        }
      )
    )
    return
  }
  const folder = file.name.replace(/\.(http|rest)$/i, '')
  const records = planHttpImport(parsed.requests, args.existing, {
    projectId: args.projectId,
    folder,
    now: Date.now()
  })
  const results = await Promise.all(
    records.map((record) => window.api.projectToolData.save(args.projectId, 'requests', record))
  )
  const failed = results.find((result) => !result.ok)
  if (failed && !failed.ok) {
    toast.error(failed.message)
    return
  }
  await importVariables(args.projectId, parsed.variables, args.environment, folder)
  toast.success(
    translate(
      'auto.components.requests.RequestHttpImport.done',
      'Imported {{value0}} requests into {{value1}}',
      { value0: String(records.length), value1: folder }
    )
  )
}
