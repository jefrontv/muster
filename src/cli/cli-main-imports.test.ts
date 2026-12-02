import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Why: build:electron-vite empties out/main after tsc compiles the CLI, so a CLI import of
// src/main only exists in the packaged app when it is an electron-vite entry.
const ALLOWED_MAIN_MODULES = new Set(['src/main/agent-hooks/managed-agent-hook-controls'])

const ROOT = resolve(__dirname, '../..')

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      return sourceFiles(path)
    }
    return /\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [path] : []
  })
}

describe('CLI runtime imports', () => {
  it('only reaches into src/main through electron-vite entries', () => {
    const offenders: string[] = []
    for (const file of sourceFiles(join(ROOT, 'src/cli'))) {
      const source = readFileSync(file, 'utf8')
      for (const match of source.matchAll(/^import\s+(?!type\s)[^;]*?from\s+'(\.[^']+)'/gms)) {
        const target = relative(ROOT, resolve(dirname(file), match[1]))
          .split('\\')
          .join('/')
        if (target.startsWith('src/main/') && !ALLOWED_MAIN_MODULES.has(target)) {
          offenders.push(`${relative(ROOT, file)} -> ${target}`)
        }
      }
    }
    expect(offenders).toEqual([])
  })
})
