// Parses XML with the renderer's DOMParser and pretty-prints it for the response view and the Format button.

const PARSER_ERROR_NAMESPACES = new Set([
  'http://www.w3.org/1999/xhtml',
  'http://www.mozilla.org/newlayout/xml/parsererror.xml'
])
const XML_DECLARATION = /^\s*(<\?xml\s[\s\S]*?\?>)/
const INDENT = '  '

/** text/xml, application/xml and any +xml type, such as application/soap+xml. */
export function isXmlContentType(contentType: string | null): boolean {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase()
  return type === 'text/xml' || type === 'application/xml' || type.endsWith('+xml')
}

/** The parsed document, or null when the text is empty or not well-formed. */
export function parseXmlDocument(text: string): Document | null {
  if (!text.trim() || typeof DOMParser === 'undefined') {
    return null
  }
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  // Why: browsers report errors as an injected <parsererror> in their own namespace, so a real element of that name is kept.
  const failed =
    PARSER_ERROR_NAMESPACES.has(doc.documentElement?.namespaceURI ?? '') ||
    Array.from(doc.getElementsByTagName('parsererror')).some((node) =>
      PARSER_ERROR_NAMESPACES.has(node.namespaceURI ?? '')
    )
  return failed || !doc.documentElement ? null : doc
}

export type XmlPrintOptions = {
  /** Show entities as the characters they stand for; the output is for reading, not sending. */
  decodeEntities: boolean
}

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeAttribute(text: string): string {
  return escapeText(text).replace(/"/g, '&quot;')
}

function isBlankText(node: Node): boolean {
  return node.nodeType === Node.TEXT_NODE && !(node.nodeValue ?? '').trim()
}

function isTextLike(node: Node): boolean {
  return node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE
}

function printLeaf(node: Node, options: XmlPrintOptions): string {
  const data = node.nodeValue ?? ''
  switch (node.nodeType) {
    case Node.TEXT_NODE:
      return options.decodeEntities ? data : escapeText(data)
    case Node.CDATA_SECTION_NODE:
      return `<![CDATA[${data}]]>`
    case Node.COMMENT_NODE:
      return `<!--${data}-->`
    case Node.PROCESSING_INSTRUCTION_NODE:
      return `<?${(node as ProcessingInstruction).target}${data ? ` ${data}` : ''}?>`
    case Node.DOCUMENT_TYPE_NODE: {
      const doctype = node as DocumentType
      const external = doctype.publicId
        ? ` PUBLIC "${doctype.publicId}" "${doctype.systemId}"`
        : doctype.systemId
          ? ` SYSTEM "${doctype.systemId}"`
          : ''
      return `<!DOCTYPE ${doctype.name}${external}>`
    }
    default:
      return ''
  }
}

function printElement(
  element: Element,
  depth: number,
  options: XmlPrintOptions,
  lines: string[]
): void {
  const pad = INDENT.repeat(depth)
  const attributes = Array.from(element.attributes)
    .map((attribute) => {
      const value = options.decodeEntities ? attribute.value : escapeAttribute(attribute.value)
      return ` ${attribute.name}="${value}"`
    })
    .join('')
  const open = `<${element.nodeName}${attributes}`
  const children = Array.from(element.childNodes).filter((child) => !isBlankText(child))
  if (children.length === 0) {
    lines.push(`${pad}${open}/>`)
    return
  }
  if (children.every(isTextLike)) {
    // Text-only elements stay on one line with their text untouched.
    const text = Array.from(element.childNodes)
      .map((child) => printLeaf(child, options))
      .join('')
    lines.push(`${pad}${open}>${text}</${element.nodeName}>`)
    return
  }
  lines.push(`${pad}${open}>`)
  for (const child of children) {
    printNode(child, depth + 1, options, lines)
  }
  lines.push(`${pad}</${element.nodeName}>`)
}

function printNode(node: Node, depth: number, options: XmlPrintOptions, lines: string[]): void {
  if (node.nodeType === Node.ELEMENT_NODE) {
    printElement(node as Element, depth, options, lines)
    return
  }
  const leaf =
    node.nodeType === Node.TEXT_NODE ? printLeaf(node, options).trim() : printLeaf(node, options)
  if (leaf) {
    lines.push(INDENT.repeat(depth) + leaf)
  }
}

/** Indented XML for a parsed document; source supplies the XML declaration, which the DOM drops. */
export function printXmlDocument(doc: Document, source: string, options: XmlPrintOptions): string {
  const lines: string[] = []
  const declaration = XML_DECLARATION.exec(source)?.[1]
  if (declaration) {
    lines.push(declaration)
  }
  for (const node of Array.from(doc.childNodes)) {
    printNode(node, 0, options, lines)
  }
  return lines.join('\n')
}

/** Indented XML, or null when the text is not well-formed. */
export function prettyPrintXml(text: string, options: XmlPrintOptions): string | null {
  const doc = parseXmlDocument(text)
  return doc ? printXmlDocument(doc, text, options) : null
}
