// Turns raw response bytes into display text, capped so a huge download never reaches the renderer.

import type { RequestSendResult } from '../../shared/requests-types'

export const REQUEST_DISPLAY_BODY_BYTES = 2 * 1024 * 1024
/** Images get a larger cap so a typical photo still previews. */
export const REQUEST_DISPLAY_IMAGE_BYTES = 10 * 1024 * 1024

const PREVIEW_IMAGE_TYPE =
  /^image\/(png|jpe?g|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon|svg\+xml)$/

const BINARY_TYPES =
  /^(image|audio|video|font)\/|^application\/(octet-stream|pdf|zip|gzip|x-tar|x-7z|wasm|vnd\.ms-|vnd\.openxmlformats|x-protobuf|protobuf)/i

export function isBinaryContentType(contentType: string | null | undefined): boolean {
  return !!contentType && BINARY_TYPES.test(contentType.trim()) && !/svg/i.test(contentType)
}

/** The image type Chromium can draw from these bytes, or null. */
export function previewImageType(contentType: string | null | undefined): string | null {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase()
  return PREVIEW_IMAGE_TYPE.test(type) ? type : null
}

export function displayBodyLimit(contentType: string | null | undefined): number {
  return previewImageType(contentType) ? REQUEST_DISPLAY_IMAGE_BYTES : REQUEST_DISPLAY_BODY_BYTES
}

export function responseBody(
  bytes: Uint8Array,
  contentType: string | null | undefined,
  truncated: boolean
): RequestSendResult['body'] {
  const text = decodeResponseBody(bytes, contentType)
  const mimeType = previewImageType(contentType)
  // A cut-off image cannot be drawn, so only whole ones preview.
  return mimeType && !truncated && bytes.byteLength > 0
    ? { text, truncated, image: { mimeType, base64: Buffer.from(bytes).toString('base64') } }
    : { text, truncated }
}

function charsetOf(contentType: string | null | undefined): string {
  return /charset=["']?([\w-]+)/i.exec(contentType ?? '')?.[1] ?? 'utf-8'
}

export function decodeResponseBody(
  bytes: Uint8Array,
  contentType: string | null | undefined
): string {
  if (isBinaryContentType(contentType)) {
    return ''
  }
  try {
    return new TextDecoder(charsetOf(contentType)).decode(bytes)
  } catch {
    return new TextDecoder('utf-8').decode(bytes)
  }
}

/** Keeps the first limit bytes of what arrives and counts the rest. */
export function createBodyAccumulator(limit = REQUEST_DISPLAY_BODY_BYTES) {
  const chunks: Uint8Array[] = []
  let kept = 0
  let total = 0
  return {
    push(chunk: Uint8Array): void {
      total += chunk.byteLength
      if (kept < limit) {
        const slice = chunk.subarray(0, limit - kept)
        chunks.push(slice)
        kept += slice.byteLength
      }
    },
    get total(): number {
      return total
    },
    bytes(): Uint8Array {
      const out = new Uint8Array(kept)
      let offset = 0
      for (const chunk of chunks) {
        out.set(chunk, offset)
        offset += chunk.byteLength
      }
      return out
    },
    get truncated(): boolean {
      return total > kept
    }
  }
}
