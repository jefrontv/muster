// How a response is shown: Monaco language, pretty JSON, sizes and status tone.
import type { RequestHeader } from '../../../../shared/requests-types'

export type ResponseLanguage = 'json' | 'html' | 'xml' | 'css' | 'javascript' | 'plaintext'

export function responseHeader(headers: readonly RequestHeader[], name: string): string | null {
  const lower = name.toLowerCase()
  return headers.find((header) => header.name.toLowerCase() === lower)?.value ?? null
}

export function responseLanguage(contentType: string | null, text: string): ResponseLanguage {
  const type = (contentType ?? '').toLowerCase()
  if (/[/+]json\b/.test(type)) {
    return 'json'
  }
  if (type.includes('html')) {
    return 'html'
  }
  if (/[/+]xml\b/.test(type)) {
    return 'xml'
  }
  if (type.includes('css')) {
    return 'css'
  }
  if (type.includes('javascript') || type.includes('ecmascript')) {
    return 'javascript'
  }
  const start = text.trimStart().slice(0, 64).toLowerCase()
  if (/^[[{]/.test(start)) {
    return 'json'
  }
  if (start.startsWith('<!doctype html') || start.startsWith('<html')) {
    return 'html'
  }
  return start.startsWith('<') ? 'xml' : 'plaintext'
}

/** Pretty-prints JSON when it parses; anything else is shown as received. */
export function formatResponseBody(text: string, language: ResponseLanguage): string {
  if (language !== 'json') {
    return text
  }
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatDuration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`
}

export type StatusTone = 'success' | 'attention' | 'danger' | 'info'

export function statusTone(status: number): StatusTone {
  if (status >= 200 && status < 300) {
    return 'success'
  }
  if (status >= 300 && status < 400) {
    return 'info'
  }
  return status >= 400 && status < 500 ? 'attention' : 'danger'
}
