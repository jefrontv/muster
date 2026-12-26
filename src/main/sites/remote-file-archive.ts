// Pulling the server's files down as two zips, ported from ocsites
// deploy/backup.py::_handle_file_operations and ::_find_prune_zip_command.
//
// Two archives rather than one: base.zip is the webroot minus the content tree, and the content
// zip is wp-content/ (Bedrock: app/) minus themes and the big media/cache dirs. Themes come from
// git, uploads are proxied to the live domain by the .htaccess rewrite, so neither is worth
// transferring.

import path from 'node:path'
import { importPathCovers } from '../../shared/site-import-file-rules'
import {
  quoteShellArgument,
  type RemoteLayout,
  type SiteRunConfig,
  type SiteRunContext,
  SiteRunStepError,
  type SiteSshSession
} from './pipeline-contract'
import { withRemotePrivateDirectory } from './remote-private-directory'

export const BASE_ARCHIVE_NAME = 'base.zip'

/** Temp artifacts an interrupted run orphans in wpDir; 'app.zip' is Bedrock's content zip. */
export const SITE_TEMP_ARCHIVE_NAMES = ['base.zip', 'wp-content.zip', 'app.zip'] as const

// Matches ocsites' 600s per-command budget. Zipping a webroot is bounded work once the big dirs
// are pruned, so a deadline here is a genuine "the server is wedged" signal.
const REMOTE_ZIP_TIMEOUT_MS = 600_000

const BASE_PRUNE_DIRS = ['.git', '.well-known', '_opcache']
const BASE_EXCLUDE_GLOBS = ['*.zip', '.gitattributes', '.gitignore']

// uploads is the load-bearing entry: it can be tens of GB. themes come from git.
const CONTENT_PRUNE_DIRS = ['themes', 'cache', 'uploads', 'webp-express', 'upgrade-temp-backup']
const CONTENT_EXCLUDE_GLOBS = ['*.zip', '*.tar.gz', 'debug.log']

/** One of the two trees an import copies: where it is walked from and what the walk leaves out. */
export type ImportArchiveTree = {
  workDir: string
  /** What a path inside this tree needs in front to read relative to the webroot. */
  prefix: string
  pruneDirs: string[]
  excludeGlobs: string[]
}

/** Both trees, with the site's skip rules folded into each prune list. The size check walks these too. */
export function importArchiveTrees(
  layout: RemoteLayout,
  skipPaths: readonly string[]
): { base: ImportArchiveTree; content: ImportArchiveTree } {
  const contentPrefix = `${layout.contentDir}/`
  return {
    base: {
      workDir: layout.webroot,
      prefix: '',
      // The content tree is pulled separately; pruning it here also keeps base.zip off uploads.
      pruneDirs: [
        ...BASE_PRUNE_DIRS,
        layout.contentDir,
        ...skipPaths.filter((skip) => !importPathCovers(layout.contentDir, skip))
      ],
      excludeGlobs: BASE_EXCLUDE_GLOBS
    },
    content: {
      workDir: `${layout.webroot}/${layout.contentDir}`,
      prefix: contentPrefix,
      pruneDirs: [
        ...CONTENT_PRUNE_DIRS,
        ...skipPaths
          .filter((skip) => skip.startsWith(contentPrefix))
          .map((skip) => skip.slice(contentPrefix.length))
      ],
      excludeGlobs: CONTENT_EXCLUDE_GLOBS
    }
  }
}

/** `find -path` reads its argument as a glob, so a literal `*`, `?` or `[` in a path is escaped. */
export function findPathPattern(relativePath: string): string {
  return quoteShellArgument(`./${relativePath.replace(/[*?[\\]/g, '\\$&')}`)
}

/** `\( -path ./a -o -path ./b \) -prune -o -type f ! -name x` — the shared front of every walk. */
export function findPrunedFiles(
  pruneDirs: readonly string[],
  excludeGlobs: readonly string[]
): string {
  const prune = pruneDirs.map((dir) => `-path ${findPathPattern(dir)}`).join(' -o ')
  const names = excludeGlobs.map((glob) => `! -name ${quoteShellArgument(glob)}`).join(' ')
  return `find . \\( ${prune} \\) -prune -o -type f ${names}`
}

/**
 * A `find -prune | zip -@` pipeline that never DESCENDS into the excluded top-level directories.
 *
 * `zip -r . -x 'uploads/*'` still walks the whole uploads tree to test each file against the
 * pattern before discarding it — catastrophic when uploads is tens of GB, because it can outlast
 * the command timeout while adding nothing. `find … -prune` never enters those directories, so a
 * huge uploads/ costs essentially nothing. `zip -@` reads the surviving file list from stdin.
 *
 * `pruneDirs` must be non-empty: `find . \( \) -prune` is a syntax error.
 *
 * The output folder is resolved before the `cd`, since it is usually relative to the login folder.
 */
export function buildPruneZipCommand(
  workDir: string,
  output: { directory: string; name: string },
  pruneDirs: string[],
  excludeGlobs: string[]
): string {
  const select = `${findPrunedFiles(pruneDirs, excludeGlobs)} -print`
  return (
    `muster_out=$(cd ${quoteShellArgument(output.directory)} && pwd) && ` +
    `cd ${quoteShellArgument(workDir)} && ${select} | zip -q "$muster_out"/${quoteShellArgument(output.name)} -@`
  )
}

export type PulledSiteArchives = {
  /** Extracts over wpDir. */
  baseArchivePath: string
  /** Extracts into wpDir/<contentDirectoryName>. */
  contentArchivePath: string
  contentDirectoryName: string
}

type ArchivePull = {
  step: string
  label: string
  workDir: string
  /** Decides where the private folder may go; the zip holds wp-config.php, so never in the web root. */
  siteRoot: string
  archiveName: string
  localArchivePath: string
  pruneDirs: string[]
  excludeGlobs: string[]
}

export async function pullRemoteFileArchives(
  context: SiteRunContext,
  config: SiteRunConfig,
  session: SiteSshSession,
  layout: RemoteLayout,
  /** Webroot-relative paths the user chose to leave on the server. */
  skipPaths: readonly string[] = []
): Promise<PulledSiteArchives> {
  const contentArchiveName = `${layout.contentDir}.zip`
  const trees = importArchiveTrees(layout, skipPaths)
  const baseArchivePath = path.join(config.wpDir, BASE_ARCHIVE_NAME)
  const contentArchivePath = path.join(config.wpDir, contentArchiveName)

  const siteRoot = layout.webroot
  await createAndDownloadArchive(context, session, {
    step: 'pull-base-archive',
    siteRoot,
    label: BASE_ARCHIVE_NAME,
    workDir: trees.base.workDir,
    archiveName: BASE_ARCHIVE_NAME,
    localArchivePath: baseArchivePath,
    pruneDirs: trees.base.pruneDirs,
    excludeGlobs: trees.base.excludeGlobs
  })

  context.throwIfCancelled()

  await createAndDownloadArchive(context, session, {
    step: 'pull-content-archive',
    siteRoot,
    label: contentArchiveName,
    workDir: trees.content.workDir,
    archiveName: contentArchiveName,
    localArchivePath: contentArchivePath,
    pruneDirs: trees.content.pruneDirs,
    excludeGlobs: trees.content.excludeGlobs
  })

  return { baseArchivePath, contentArchivePath, contentDirectoryName: layout.contentDir }
}

async function createAndDownloadArchive(
  context: SiteRunContext,
  session: SiteSshSession,
  pull: ArchivePull
): Promise<void> {
  context.status(`Creating ${pull.label}…`)
  await withRemotePrivateDirectory(
    session,
    { siteRoot: pull.siteRoot, step: pull.step, files: [pull.archiveName] },
    async (directory) => {
      const command = buildPruneZipCommand(
        pull.workDir,
        { directory, name: pull.archiveName },
        pull.pruneDirs,
        pull.excludeGlobs
      )
      const created = await session.exec(command, { timeoutMs: REMOTE_ZIP_TIMEOUT_MS })
      if (created.code !== 0) {
        throw new SiteRunStepError(
          pull.step,
          `Error creating ${pull.label}: ${created.stderr.trim() || `zip exited ${created.code}`}`
        )
      }
      context.status(`Downloading ${pull.label}…`)
      await session.download(
        `${directory}/${pull.archiveName}`,
        pull.localArchivePath,
        (transferred, total) => {
          context.progress({ label: `Downloading ${pull.label}`, transferred, total })
        }
      )
    }
  )
}
