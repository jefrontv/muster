import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SiteSshSession } from './pipeline-contract'
import {
  buildCreatePrivateDirectoryCommand,
  withRemotePrivateDirectory
} from './remote-private-directory'

describe.skipIf(process.platform === 'win32')('the create command under a real shell', () => {
  let home = ''
  let temp = ''

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'muster-private-home-'))
    temp = mkdtempSync(join(tmpdir(), 'muster-private-temp-'))
    mkdirSync(join(home, 'public_html'))
  })

  afterEach(() => {
    rmSync(home, { recursive: true, force: true })
    rmSync(temp, { recursive: true, force: true })
  })

  function create(siteRoot: string): string {
    const result = spawnSync('/bin/sh', ['-c', buildCreatePrivateDirectoryCommand(siteRoot)], {
      cwd: home,
      env: { PATH: process.env.PATH ?? '', TMPDIR: temp },
      encoding: 'utf8'
    })
    expect(result.stderr).toBe('')
    expect(result.status).toBe(0)
    return result.stdout.trim()
  }

  it('makes an owner-only folder in the login folder, beside the web root', () => {
    const directory = create('public_html')
    expect(directory).toMatch(/^\.\/\.muster-tmp\./)
    expect(statSync(resolve(home, directory)).mode & 0o777).toBe(0o700)
    expect(readdirSync(join(home, 'public_html'))).toEqual([])
  })

  it.each(['.', '', '/'])(
    'uses the temp folder when the site root %j covers the login folder',
    (root) => {
      expect(create(root).startsWith(`${temp}/.muster-tmp.`)).toBe(true)
    }
  )

  it('uses the temp folder when the site root cannot be resolved', () => {
    expect(create('no-such-folder').startsWith(temp)).toBe(true)
  })

  it('treats a sibling whose name starts the same as outside the web root', () => {
    mkdirSync(join(home, 'web'))
    expect(create(join(home, 'web'))).toMatch(/^\.\/\.muster-tmp\./)
  })

  it('clears password files older builds left in the web root, and nothing else', () => {
    const web = join(home, 'public_html')
    for (const name of ['.muster-dump.cnf', '.muster-theme.cnf', 'index.php', 'db_backup.sql.gz']) {
      writeFileSync(join(web, name), 'x')
    }
    create('public_html')
    expect(readdirSync(web).sort()).toEqual(['db_backup.sql.gz', 'index.php'])
  })

  it('removes folders a killed run left a day ago and keeps recent ones', () => {
    const stale = join(home, '.muster-tmp.stale')
    const recent = join(home, '.muster-tmp.recent')
    for (const directory of [stale, recent]) {
      mkdirSync(directory)
      writeFileSync(join(directory, 'mysql.cnf'), 'x')
    }
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000)
    utimesSync(stale, twoDaysAgo, twoDaysAgo)
    create('public_html')
    expect(existsSync(stale)).toBe(false)
    expect(existsSync(recent)).toBe(true)
  })

  it('keeps a site root with quotes and spaces as one argument', () => {
    const odd = "we'ird $(touch canary) dir"
    mkdirSync(join(home, odd))
    create(odd)
    expect(existsSync(join(home, 'canary'))).toBe(false)
  })
})

describe('withRemotePrivateDirectory', () => {
  const options = { siteRoot: 'public_html', step: 'database-dump', files: ['a', 'b'] }

  function fakeSession(stdout: string, code = 0) {
    const removeRemoteFile = vi.fn(async () => undefined)
    const session = {
      exec: async () => ({ code, stdout, stderr: code === 0 ? '' : 'disk full' }),
      removeRemoteFile
    } as unknown as SiteSshSession
    return { session, removeRemoteFile }
  }

  it('removes the files, then the folder, even when the work fails', async () => {
    const { session, removeRemoteFile } = fakeSession('Welcome!\n./.muster-tmp.x\n')
    await expect(
      withRemotePrivateDirectory(session, options, async (directory) => {
        expect(directory).toBe('./.muster-tmp.x')
        throw new Error('boom')
      })
    ).rejects.toThrow('boom')
    expect(removeRemoteFile.mock.calls).toEqual([
      ['./.muster-tmp.x/a'],
      ['./.muster-tmp.x/b'],
      ['./.muster-tmp.x']
    ])
  })

  it.each([
    ['', 0],
    ['./.muster-tmp.x', 1]
  ])('writes nothing when the folder could not be made (%j, exit %i)', async (stdout, code) => {
    const { session } = fakeSession(stdout, code)
    const work = vi.fn()
    await expect(withRemotePrivateDirectory(session, options, work)).rejects.toThrow(
      /Could not create a private folder/
    )
    expect(work).not.toHaveBeenCalled()
  })
})
