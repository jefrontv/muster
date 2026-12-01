// Uploads a draft's stored files to ActiveCollab and returns the codes a comment or task attaches.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import type { BotsCommentDraftAttachment } from '../../shared/bots-comment-draft-types'
import { acClient } from '../ipc/activecollab-operation-context'
import { uploadAcCommentAttachments } from './comment-attachment-upload'

type ReadBytes = (
  attachmentId: string
) => Promise<{ ok: true; value: Uint8Array } | { ok: false; reason: string }>

export async function uploadDraftFiles(
  files: readonly BotsCommentDraftAttachment[],
  read: ReadBytes
): Promise<{ ok: true; codes: string[] } | { ok: false; message: string }> {
  if (files.length === 0) {
    return { ok: true, codes: [] }
  }
  const folder = await mkdtemp(join(tmpdir(), 'muster-draft-files-'))
  try {
    const paths: string[] = []
    for (const [index, file] of files.entries()) {
      const bytes = await read(file.id)
      if (!bytes.ok) {
        const why = 'message' in bytes ? String(bytes.message) : bytes.reason
        return { ok: false, message: `${file.name} couldn't be read: ${why}` }
      }
      // One folder per file keeps two files with the same name apart.
      const dir = join(folder, String(index))
      await mkdir(dir)
      const path = join(dir, basename(file.name) || `file-${index}`)
      await writeFile(path, bytes.value)
      paths.push(path)
    }
    const uploaded = await uploadAcCommentAttachments({ http: acClient().http, paths })
    return { ok: true, codes: uploaded.map((file) => file.code) }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}
