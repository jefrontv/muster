// Reads the files an agent points the Requests tools at (.http imports, .env files), inside its working folder only.
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, extname, isAbsolute, relative, resolve } from 'node:path'
import { ProjectToolAgentInputError } from './project-tool-agent-input'
import { parseEnvFile, pickEnvValues } from './project-tool-request-extras'

const MAX_BYTES = 1_000_000

function fail(message: string): never {
  throw new ProjectToolAgentInputError(message)
}

function isInside(root: string, target: string): boolean {
  const inside = relative(root, target)
  return inside !== '' && !inside.startsWith('..') && !isAbsolute(inside)
}

function readInside(cwd: string, requested: string, key: string): string {
  const trimmed = requested.trim()
  if (!trimmed) {
    return fail(`'${key}' is required.`)
  }
  const target = resolve(cwd, trimmed)
  if (!isInside(resolve(cwd), target)) {
    return fail(`'${key}' must be a path inside your working directory.`)
  }
  let real: string
  try {
    real = realpathSync(target)
  } catch {
    return fail(`'${key}': no file at ${trimmed}.`)
  }
  // Why: a symlink inside cwd must not reach a file outside it.
  if (!isInside(realpathSync(cwd), real)) {
    return fail(`'${key}' must be a path inside your working directory.`)
  }
  const stats = statSync(real)
  if (!stats.isFile() || stats.size > MAX_BYTES) {
    return fail(`'${key}' must be a file of at most 1 MB.`)
  }
  return readFileSync(real, 'utf-8')
}

/** The file's text and the folder its requests go in by default (the file's name). */
export function readHttpImportFile(
  cwd: string,
  requested: string
): { text: string; folder: string } {
  const extension = extname(requested.trim()).toLowerCase()
  if (!['.http', '.rest'].includes(extension)) {
    return fail("'path' must end in .http or .rest.")
  }
  return {
    text: readInside(cwd, requested, 'path'),
    folder: basename(requested.trim(), extension)
  }
}

/** Values picked from a .env file by `map`; the caller passes them on and never prints them. */
export function readEnvFileValues(
  cwd: string,
  requested: string,
  map: unknown
): { values: Record<string, string>; missing: string[] } {
  return pickEnvValues(parseEnvFile(readInside(cwd, requested, 'from_env_file')), map)
}
