// Export to the .http format read by VS Code REST Client and JetBrains HTTP Client.
import type { RequestMessage } from './request-message'

export type HttpFileRequest = { name: string; message: RequestMessage }

// Values for names like these stay blank so an export never commits a credential.
const SECRET_NAME = /token|secret|passw|pwd|key|auth|cookie|session|credential/i

export function isSecretVariableName(name: string): boolean {
  return SECRET_NAME.test(name)
}

function singleLine(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').trim()
}

/** Variables become REST Client file variables (@name = value); placeholders stay in the requests. */
export function requestsToHttpFile(
  requests: readonly HttpFileRequest[],
  variables: readonly [name: string, value: string][] = []
): string {
  const lines: string[] = []
  for (const [name, value] of variables) {
    lines.push(`@${name} = ${isSecretVariableName(name) ? '' : singleLine(value)}`.trimEnd())
  }
  if (lines.length > 0) {
    lines.push('')
  }
  requests.forEach(({ name, message }, index) => {
    if (index > 0) {
      lines.push('')
    }
    lines.push(`### ${singleLine(name)}`.trimEnd())
    lines.push(`${message.method} ${message.url} HTTP/1.1`)
    for (const [header, value] of message.headers) {
      lines.push(`${header}: ${singleLine(value)}`)
    }
    if (message.body !== null && message.body.length > 0) {
      lines.push('')
      lines.push(message.body.replace(/\r\n/g, '\n'))
    }
  })
  return `${lines.join('\n')}\n`
}

/** A file name for the export, from the request name. */
export function httpFileName(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return `${slug || 'request'}.http`
}
