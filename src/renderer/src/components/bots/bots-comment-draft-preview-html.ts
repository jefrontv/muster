// A draft's HTML for the read-only preview: the comment composer's own tags, no link targets, no blank spacer paragraphs.
import { ACTIVECOLLAB_COMMENT_ALLOWED_TAGS } from '../activecollab-comment-body-html'

const ALLOWED = new Set<string>(ACTIVECOLLAB_COMMENT_ALLOWED_TAGS)

// Rebuilt node by node rather than sanitized in place, so nothing outside the allow-list survives.
function copyInto(target: Node, source: Node, doc: Document): void {
  for (const child of source.childNodes) {
    if (child.nodeType === 3) {
      target.appendChild(doc.createTextNode(child.textContent ?? ''))
      continue
    }
    if (child.nodeType !== 1) {
      continue
    }
    const element = child as Element
    const tag = element.tagName.toLowerCase()
    if (tag === 'script' || tag === 'style') {
      continue
    }
    if (!ALLOWED.has(tag)) {
      copyInto(target, element, doc)
      continue
    }
    // No href: a click inside the preview must not navigate the app window.
    const copy = doc.createElement(tag)
    const userId = element.getAttribute('data-user-id')
    if (tag === 'span' && element.classList.contains('new_mention') && userId) {
      // Same chip as the comment composer, so the preview matches what was typed.
      copy.className = 'activecollab-comment-mention'
      copy.setAttribute('data-user-id', userId)
      copy.textContent = `@${(element.textContent ?? '').replace(/^@/, '').trim()}`
      target.appendChild(copy)
      continue
    }
    copyInto(copy, element, doc)
    target.appendChild(copy)
  }
}

export function draftPreviewHtml(bodyHtml: string): string {
  const parsed = new DOMParser().parseFromString(bodyHtml, 'text/html')
  const doc = document.implementation.createHTMLDocument('')
  const root = doc.createElement('div')
  copyInto(root, parsed.body, doc)
  for (const paragraph of root.querySelectorAll('p')) {
    if (!paragraph.textContent?.replace(/\u00a0/g, ' ').trim()) {
      paragraph.remove()
    }
  }
  return root.innerHTML
}
