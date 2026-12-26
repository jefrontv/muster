// A 0700 folder on the server for the database password file, the dump and the file archives.
//
// Why: these used to sit in the web root under fixed names, so anyone who guessed the URL could
// download a customer's database while an import ran, or after one died.

import { quoteShellArgument, SiteRunStepError, type SiteSshSession } from './pipeline-contract'

const PREFIX = '.muster-tmp.'
const CREATE_TIMEOUT_MS = 30_000

/** Password files older builds left in the web root when a run died. */
const LEGACY_OPTION_FILENAMES = ['.muster-dump.cnf', '.muster-theme.cnf', '.muster-healthcheck.cnf']

/**
 * Prints the new folder. It goes in the login folder, as a relative path, because an SFTP server
 * may be rooted there and see different absolute paths than the shell. When the login folder is
 * itself served by the site, it goes in the temp folder instead.
 */
export function buildCreatePrivateDirectoryCommand(siteRoot: string): string {
  const root = quoteShellArgument(siteRoot || '.')
  const legacy = LEGACY_OPTION_FILENAMES.map((name) =>
    quoteShellArgument(`${siteRoot || '.'}/${name}`)
  ).join(' ')
  const script = [
    'umask 077',
    `rm -f -- ${legacy}`,
    'home=$(pwd -P)',
    `root=$(cd ${root} 2>/dev/null && pwd -P)`,
    'base=.',
    'case "$home/" in "${root%/}"/*) base=${TMPDIR:-/tmp};; esac',
    // A run that was killed cannot clean up after itself; a day is longer than any import.
    `find "$base" -maxdepth 1 -type d -name '${PREFIX}*' -user "$(id -u)" -mmin +1440 -exec rm -rf -- {} + 2>/dev/null`,
    `mktemp -d "$base/${PREFIX}XXXXXXXXXX"`
  ].join('\n')
  return `sh -c ${quoteShellArgument(script)}`
}

async function createPrivateDirectory(
  session: SiteSshSession,
  siteRoot: string,
  step: string
): Promise<string> {
  const result = await session.exec(buildCreatePrivateDirectoryCommand(siteRoot), {
    timeoutMs: CREATE_TIMEOUT_MS
  })
  const directory = result.stdout.trim().split('\n').at(-1)?.trim() ?? ''
  if (result.code !== 0 || !directory.includes(PREFIX)) {
    throw new SiteRunStepError(
      step,
      `Could not create a private folder on the server: ${result.stderr.trim() || `mktemp exited ${result.code}`}`
    )
  }
  return directory
}

/**
 * Runs `work` with a private folder and removes it whatever happens. `files` are the names `work`
 * may create: they are deleted one by one because a cancelled run can no longer execute commands.
 */
export async function withRemotePrivateDirectory<T>(
  session: SiteSshSession,
  options: { siteRoot: string; step: string; files: readonly string[] },
  work: (directory: string) => Promise<T>
): Promise<T> {
  const directory = await createPrivateDirectory(session, options.siteRoot, options.step)
  try {
    return await work(directory)
  } finally {
    for (const name of options.files) {
      await session.removeRemoteFile(`${directory}/${name}`)
    }
    await session.removeRemoteFile(directory)
  }
}
