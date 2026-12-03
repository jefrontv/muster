// Pretty, Raw and JSON views of an XML response, and which one each tab last picked.
import type { ResponseLanguage } from './request-response-view'
import { parseXmlDocument, printXmlDocument } from './xml-response-format'
import { xmlDocumentToJson } from './xml-to-json'

export type XmlResponseView = 'pretty' | 'raw' | 'json'

export const XML_RESPONSE_VIEWS: readonly XmlResponseView[] = ['pretty', 'raw', 'json']
/** Above this the DOM parse and reprint lag the tab, so the body is shown raw. */
export const XML_VIEW_MAX_CHARS = 2 * 1024 * 1024
export const DEFAULT_XML_RESPONSE_VIEW: XmlResponseView = 'pretty'

export type XmlResponseDisplay = {
  text: string
  language: ResponseLanguage
  /** Why the views are not offered; null when they are. */
  fallback: 'tooLarge' | 'notWellFormed' | null
}

export function xmlResponseDisplay(source: string, view: XmlResponseView): XmlResponseDisplay {
  if (source.length > XML_VIEW_MAX_CHARS) {
    return { text: source, language: 'xml', fallback: 'tooLarge' }
  }
  const doc = parseXmlDocument(source)
  if (!doc) {
    return { text: source, language: 'xml', fallback: 'notWellFormed' }
  }
  switch (view) {
    case 'raw':
      return { text: source, language: 'xml', fallback: null }
    case 'pretty':
      return {
        text: printXmlDocument(doc, source, { decodeEntities: true }),
        language: 'xml',
        fallback: null
      }
    case 'json':
      return {
        text: JSON.stringify(xmlDocumentToJson(doc), null, 2),
        language: 'json',
        fallback: null
      }
  }
}

const MAX_REMEMBERED = 50
const rememberedViews = new Map<string, XmlResponseView>()

export function readXmlResponseView(sessionKey: string | undefined): XmlResponseView {
  return (sessionKey && rememberedViews.get(sessionKey)) || DEFAULT_XML_RESPONSE_VIEW
}

export function writeXmlResponseView(sessionKey: string | undefined, view: XmlResponseView): void {
  if (!sessionKey) {
    return
  }
  rememberedViews.delete(sessionKey)
  rememberedViews.set(sessionKey, view)
  if (rememberedViews.size > MAX_REMEMBERED) {
    const oldest = rememberedViews.keys().next().value
    if (oldest !== undefined) {
      rememberedViews.delete(oldest)
    }
  }
}
