// Per-project JSON records and large files (Lighthouse reports) for the Requests and Lighthouse tabs.
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  isProjectToolDataCollection,
  PROJECT_TOOL_DATA_LIMITS,
  type ProjectToolDataChange,
  type ProjectToolDataCollection,
  type ProjectToolDataErrorCode,
  type ProjectToolDataInput,
  type ProjectToolDataRecordMap
} from '../../shared/project-tool-data-types'
import { isProjectToolDataProjectId } from '../../shared/project-tool-data-project-id'

export class ProjectToolDataError extends Error {
  constructor(
    readonly code: ProjectToolDataErrorCode,
    message: string
  ) {
    super(message)
  }
}

type CollectionFile<C extends ProjectToolDataCollection> = {
  version: 1
  records: ProjectToolDataRecordMap[C][]
}

type Codec<C extends ProjectToolDataCollection> = {
  /** `stored` is the same record as it is on disk now, if there is one. */
  encode: (
    record: ProjectToolDataRecordMap[C],
    stored?: ProjectToolDataRecordMap[C]
  ) => ProjectToolDataRecordMap[C]
  decode: (record: ProjectToolDataRecordMap[C]) => ProjectToolDataRecordMap[C]
}

/** Per-collection transforms between what callers see and what is written to disk. */
export type ProjectToolDataCodecs = { [C in ProjectToolDataCollection]?: Codec<C> }

type Options = { rootDir: string; newId?: () => string; codecs?: ProjectToolDataCodecs }

const RECORD_ID = /^[A-Za-z0-9_-]{1,128}$/
const FILE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,127}$/

export function isProjectToolDataRecordId(value: unknown): value is string {
  return typeof value === 'string' && RECORD_ID.test(value)
}

export function isProjectToolDataFileName(value: unknown): value is string {
  return typeof value === 'string' && FILE_NAME.test(value) && !value.includes('..')
}

function writeAtomic(file: string, data: string | Uint8Array): void {
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.${randomUUID()}.tmp`
  try {
    writeFileSync(tmp, data)
    renameSync(tmp, file)
  } catch (error) {
    rmSync(tmp, { force: true })
    throw error
  }
}

export type ProjectToolDataStore = ReturnType<typeof createProjectToolDataStore>

export function createProjectToolDataStore({ rootDir, newId = randomUUID, codecs = {} }: Options) {
  const listeners = new Set<(change: ProjectToolDataChange) => void>()

  function emit(change: ProjectToolDataChange): void {
    for (const listener of listeners) {
      listener(change)
    }
  }

  // Hashed so any project key is a safe folder name on every platform.
  function projectDir(projectId: string): string {
    if (!isProjectToolDataProjectId(projectId)) {
      throw new ProjectToolDataError('invalid', 'Unknown project.')
    }
    const hash = createHash('sha256').update(projectId).digest('hex').slice(0, 32)
    return join(rootDir, `p_${hash}`)
  }

  function collectionFile(projectId: string, collection: ProjectToolDataCollection): string {
    if (!isProjectToolDataCollection(collection)) {
      throw new ProjectToolDataError('invalid', 'Unknown collection.')
    }
    return join(projectDir(projectId), `${collection}.json`)
  }

  function readStoredRecords<C extends ProjectToolDataCollection>(
    projectId: string,
    collection: C
  ): ProjectToolDataRecordMap[C][] {
    try {
      const parsed = JSON.parse(
        readFileSync(collectionFile(projectId, collection), 'utf-8')
      ) as CollectionFile<C>
      return Array.isArray(parsed?.records)
        ? parsed.records.filter((record) => isProjectToolDataRecordId(record?.id))
        : []
    } catch (error) {
      if (error instanceof ProjectToolDataError) {
        throw error
      }
      return []
    }
  }

  function readRecords<C extends ProjectToolDataCollection>(
    projectId: string,
    collection: C
  ): ProjectToolDataRecordMap[C][] {
    const codec = codecs[collection] as Codec<C> | undefined
    const stored = readStoredRecords(projectId, collection)
    return codec ? stored.map((record) => codec.decode(record)) : stored
  }

  function writeRecords<C extends ProjectToolDataCollection>(
    projectId: string,
    collection: C,
    records: ProjectToolDataRecordMap[C][]
  ): void {
    const dir = projectDir(projectId)
    const codec = codecs[collection] as Codec<C> | undefined
    const stored = new Map(
      codec ? readStoredRecords(projectId, collection).map((record) => [record.id, record]) : []
    )
    // The key file lets a person map a hashed folder back to its project.
    writeAtomic(join(dir, 'project.json'), JSON.stringify({ projectId }, null, 2))
    writeAtomic(
      collectionFile(projectId, collection),
      JSON.stringify(
        {
          version: 1,
          records: codec
            ? records.map((record) => codec.encode(record, stored.get(record.id)))
            : records
        } satisfies CollectionFile<C>,
        null,
        2
      )
    )
  }

  function list<C extends ProjectToolDataCollection>(
    projectId: string,
    collection: C
  ): ProjectToolDataRecordMap[C][] {
    return readRecords(projectId, collection)
  }

  function get<C extends ProjectToolDataCollection>(
    projectId: string,
    collection: C,
    id: string
  ): ProjectToolDataRecordMap[C] | null {
    return readRecords(projectId, collection).find((record) => record.id === id) ?? null
  }

  /** Inserts or replaces by id; a record without an id gets a new one. */
  function save<C extends ProjectToolDataCollection>(
    projectId: string,
    collection: C,
    input: ProjectToolDataInput<C>
  ): ProjectToolDataRecordMap[C] {
    if (input.id !== undefined && !isProjectToolDataRecordId(input.id)) {
      throw new ProjectToolDataError('invalid', 'Record ids use letters, digits, - and _.')
    }
    const record = { ...input, id: input.id ?? newId() } as ProjectToolDataRecordMap[C]
    if (JSON.stringify(record).length > PROJECT_TOOL_DATA_LIMITS.recordBytes) {
      throw new ProjectToolDataError('too_large', 'This record is too large to save.')
    }
    const records = readRecords(projectId, collection)
    const index = records.findIndex((existing) => existing.id === record.id)
    let next =
      index === -1
        ? [...records, record]
        : records.map((existing, i) => (i === index ? record : existing))
    const cap =
      collection === 'request-history'
        ? PROJECT_TOOL_DATA_LIMITS.requestHistory
        : PROJECT_TOOL_DATA_LIMITS.recordsPerCollection
    if (next.length > cap) {
      if (collection !== 'request-history') {
        throw new ProjectToolDataError('too_large', 'This project has too many saved records.')
      }
      next = next.slice(next.length - cap)
    }
    writeRecords(projectId, collection, next)
    emit({ projectId, collection, id: record.id, kind: 'saved' })
    return record
  }

  function remove(projectId: string, collection: ProjectToolDataCollection, id: string): boolean {
    const records = readRecords(projectId, collection)
    const next = records.filter((record) => record.id !== id)
    if (next.length === records.length) {
      return false
    }
    writeRecords(projectId, collection, next)
    emit({ projectId, collection, id, kind: 'deleted' })
    return true
  }

  function filePath(projectId: string, name: string): string {
    if (!isProjectToolDataFileName(name)) {
      throw new ProjectToolDataError('invalid', 'File names use letters, digits, ., - and _.')
    }
    return join(projectDir(projectId), 'files', name)
  }

  /** Stores a large file (e.g. a Lighthouse report) and returns its name for a record to keep. */
  function writeFile(projectId: string, name: string, data: string | Uint8Array): string {
    const size = typeof data === 'string' ? Buffer.byteLength(data) : data.byteLength
    if (size > PROJECT_TOOL_DATA_LIMITS.fileBytes) {
      throw new ProjectToolDataError('too_large', 'This file is too large to store.')
    }
    writeAtomic(filePath(projectId, name), data)
    return name
  }

  function readFile(projectId: string, name: string): string | null {
    try {
      return readFileSync(filePath(projectId, name), 'utf-8')
    } catch (error) {
      if (error instanceof ProjectToolDataError) {
        throw error
      }
      return null
    }
  }

  function deleteFile(projectId: string, name: string): void {
    rmSync(filePath(projectId, name), { force: true })
  }

  function onChanged(listener: (change: ProjectToolDataChange) => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return { list, get, save, remove, filePath, writeFile, readFile, deleteFile, onChanged }
}
