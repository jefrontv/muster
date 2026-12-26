// Whether an unattended update may run its command.
//
// The catalog is fetched, and its commands go to a shell. A command is trusted when it shipped in
// this build or the user already ran it from the dialog; anything else waits for them to look.

import type { ExtensionEntry } from './extension-catalog-types'
import { extensionCommandSpec } from './extension-command-resolution'

export function unattendedUpdateCommand(entry: ExtensionEntry): string | null {
  const spec = extensionCommandSpec(entry)
  return spec?.update ?? spec?.install ?? null
}

export function isUpdateCommandChanged(
  entry: ExtensionEntry,
  shipped: readonly ExtensionEntry[],
  approved: Readonly<Record<string, string>> | undefined
): boolean {
  const command = unattendedUpdateCommand(entry)
  if (command === null || approved?.[entry.id] === command) {
    return false
  }
  const shippedEntry = shipped.find((candidate) => candidate.id === entry.id)
  return !shippedEntry || unattendedUpdateCommand(shippedEntry) !== command
}
