// Converts an XML document to plain JSON for reading SOAP and other XML responses.
import { parseXmlDocument } from './xml-response-format'

export type XmlJsonValue = string | XmlJsonObject | XmlJsonValue[]
export type XmlJsonObject = { [key: string]: XmlJsonValue }

function setKey(target: XmlJsonObject, key: string, value: XmlJsonValue): void {
  // Why: assigning "__proto__" would replace the prototype instead of adding a key.
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true
  })
}

function addChild(target: XmlJsonObject, key: string, value: XmlJsonValue): void {
  if (!Object.prototype.hasOwnProperty.call(target, key)) {
    setKey(target, key, value)
    return
  }
  const existing = target[key]
  // Element values are never arrays themselves, so an array here means repeated siblings.
  setKey(target, key, Array.isArray(existing) ? [...existing, value] : [existing, value])
}

function isNamespaceDeclaration(attribute: Attr): boolean {
  return attribute.name === 'xmlns' || attribute.name.startsWith('xmlns:')
}

/** Names without their namespace prefix: soap:Envelope becomes Envelope. */
function localName(node: Element | Attr): string {
  // Why: some DOMs report a prefixed attribute's localName with its prefix.
  return (node.localName || node.nodeName).replace(/^[^:]*:/, '')
}

export function xmlElementToJson(element: Element): XmlJsonValue {
  const result: XmlJsonObject = {}
  for (const attribute of Array.from(element.attributes)) {
    if (!isNamespaceDeclaration(attribute)) {
      setKey(result, `@${localName(attribute)}`, attribute.value)
    }
  }
  const texts: string[] = []
  let hasElements = false
  for (const child of Array.from(element.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      hasElements = true
      addChild(result, localName(child as Element), xmlElementToJson(child as Element))
    } else if (child.nodeType === Node.TEXT_NODE || child.nodeType === Node.CDATA_SECTION_NODE) {
      texts.push(child.nodeValue ?? '')
    }
  }
  const hasAttributes = Object.keys(result).length > 0
  if (!hasElements && !hasAttributes) {
    return texts.join('')
  }
  // Mixed content drops the indentation between elements and keeps the words.
  const text = hasElements
    ? texts
        .map((part) => part.trim())
        .filter(Boolean)
        .join(' ')
    : texts.join('')
  if (text.trim()) {
    setKey(result, '#text', text)
  }
  return result
}

export function xmlDocumentToJson(doc: Document): XmlJsonObject {
  const result: XmlJsonObject = {}
  setKey(result, localName(doc.documentElement), xmlElementToJson(doc.documentElement))
  return result
}

/** JSON for the XML text, or null when it is not well-formed. */
export function xmlToJson(text: string): XmlJsonObject | null {
  const doc = parseXmlDocument(text)
  return doc ? xmlDocumentToJson(doc) : null
}
