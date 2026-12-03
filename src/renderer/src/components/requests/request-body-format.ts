// Format button support: which bodies can be pretty-printed and their formatted text.
import type { RequestBody } from '../../../../shared/requests-types'
import { isXmlContentType, prettyPrintXml } from './xml-response-format'

export type RequestBodyFormat = 'json' | 'xml'

export function requestBodyFormat(body: RequestBody): RequestBodyFormat | null {
  if (body.kind === 'json') {
    return 'json'
  }
  if (body.kind !== 'raw') {
    return null
  }
  if (isXmlContentType(body.contentType)) {
    return 'xml'
  }
  const type = body.contentType.split(';')[0].trim().toLowerCase()
  return type === 'application/json' || type.endsWith('+json') ? 'json' : null
}

/** The body pretty-printed, or null when it does not parse. */
export function formatRequestBodyText(text: string, format: RequestBodyFormat): string | null {
  if (!text.trim()) {
    return null
  }
  if (format === 'xml') {
    return prettyPrintXml(text, { decodeEntities: false })
  }
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return null
  }
}
