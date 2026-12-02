// Turns raw response bytes into display text, capped so a huge download never reaches the renderer.

export const REQUEST_DISPLAY_BODY_BYTES = 2 * 1024 * 1024

const BINARY_TYPES =
  /^(image|audio|video|font)\/|^application\/(octet-stream|pdf|zip|gzip|x-tar|x-7z|wasm|vnd\.ms-|vnd\.openxmlformats|x-protobuf|protobuf)/i

export function isBinaryContentType(contentType: string | null | undefined): boolean {
  return !!contentType && BINARY_TYPES.test(contentType.trim()) && !/svg/i.test(contentType)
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
