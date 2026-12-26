// Secret environment values stay out of the UI, history and exports; only the send uses them.
import { requestVariableNames, type RequestVariableParts } from './request-variables'

export const SECRET_VARIABLE_MASK = '••••••'

export function secretVariableNames(secretNames: readonly string[] | undefined): Set<string> {
  return new Set(secretNames ?? [])
}

/** Replaces each secret value with `replacement`, or drops it when `replacement` is null. */
export function hideSecretVariables(
  variables: Readonly<Record<string, string>>,
  secretNames: ReadonlySet<string>,
  replacement: string | null
): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [name, value] of Object.entries(variables)) {
    if (!secretNames.has(name)) {
      result[name] = value
    } else if (replacement !== null) {
      result[name] = replacement
    }
  }
  return result
}

/** Unreadable secrets this request would send as blanks. */
export function unreadableSecretsUsed(
  request: RequestVariableParts,
  unreadable: readonly string[] | undefined
): string[] {
  return unreadable?.length
    ? requestVariableNames(request).filter((name) => unreadable.includes(name))
    : []
}
