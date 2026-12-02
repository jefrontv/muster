// Lets the review window read the images a plan links to, and nothing else beside the plan.
import { extname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { authorizeExternalPath } from '../ipc/filesystem-auth'
import type { PlanAnnotationRequest } from '../../shared/plan-annotation-types'

const IMAGE_EXTENSIONS = new Set([
  '.apng',
  '.avif',
  '.bmp',
  '.gif',
  '.ico',
  '.jpeg',
  '.jpg',
  '.png',
  '.svg',
  '.webp'
])
const MARKDOWN_IMAGE = /!\[[^\]]*\]\(\s*(<[^>]+>|[^)\s]+)/g
const HTML_IMAGE = /<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi

/** Local image files the plan references, resolved the way the renderer's image loader does. */
export function planImagePaths(content: string, planPath: string): string[] {
  const base = pathToFileURL(planPath)
  const paths = new Set<string>()
  const sources = [
    ...[...content.matchAll(MARKDOWN_IMAGE)].map((match) => match[1].replace(/^<|>$/g, '')),
    ...[...content.matchAll(HTML_IMAGE)].map((match) => match[1])
  ]
  for (const source of sources) {
    let url: URL
    try {
      url = new URL(source, base)
    } catch {
      continue
    }
    if (url.protocol !== 'file:') {
      continue
    }
    const path = fileURLToPath(url)
    if (IMAGE_EXTENSIONS.has(extname(path).toLowerCase())) {
      paths.add(path)
    }
  }
  return [...paths]
}

export function authorizePlanImages(request: PlanAnnotationRequest): void {
  if (!request.planPath) {
    return
  }
  for (const path of planImagePaths(request.content, request.planPath)) {
    authorizeExternalPath(path)
  }
}
