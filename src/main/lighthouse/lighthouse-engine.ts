// Starts the Lighthouse utility process for one run and relays its phases and result.
import { app, utilityProcess, type UtilityProcess } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { LighthouseProgressPhase } from '../../shared/lighthouse-api-types'
import type { LighthouseRunOptions } from '../../shared/lighthouse-types'
import type { LighthouseWorkerReply, LighthouseWorkerRequest } from './lighthouse-worker-messages'

export type LighthouseEngineResult = { json: string; html: string }

export type LighthouseEngineHandle = {
  result: Promise<LighthouseEngineResult>
  cancel: () => void
}

export type LighthouseEngine = (
  options: LighthouseRunOptions,
  onPhase: (phase: LighthouseProgressPhase, message: string) => void
) => LighthouseEngineHandle

const WORKER_FILE = 'lighthouse-worker.js'
const CANCEL_GRACE_MS = 2000

/** The built worker sits beside the main bundle; shared chunks live one folder down. */
export function lighthouseWorkerEntryPath(
  bundleDir: string,
  appPath: string,
  exists: (path: string) => boolean
): string | null {
  // Packaged builds unpack the worker so the utility process loads it from disk.
  const unpackedDir = bundleDir.replace(/app\.asar(?=[\\/]|$)/, 'app.asar.unpacked')
  const candidates = [
    join(unpackedDir, WORKER_FILE),
    join(unpackedDir, '..', WORKER_FILE),
    join(bundleDir, WORKER_FILE),
    join(bundleDir, '..', WORKER_FILE),
    join(appPath, 'out', 'main', WORKER_FILE),
    join(appPath, WORKER_FILE)
  ]
  return candidates.find((candidate) => exists(candidate)) ?? null
}

function killPid(pid: number | null): void {
  if (pid === null) {
    return
  }
  try {
    process.kill(pid)
  } catch {
    // Already exited.
  }
}

export const runLighthouseInUtilityProcess: LighthouseEngine = (options, onPhase) => {
  let proc: UtilityProcess | null = null
  let browserPid: number | null = null
  let settled = false

  const result = new Promise<LighthouseEngineResult>((resolve, reject) => {
    const entry = lighthouseWorkerEntryPath(__dirname, app.getAppPath(), existsSync)
    if (!entry) {
      reject(new Error('This build of Muster is missing its Lighthouse runner.'))
      return
    }
    const child = utilityProcess.fork(entry, [], {
      serviceName: 'Muster Lighthouse',
      stdio: 'ignore'
    })
    proc = child
    child.once('spawn', () => {
      child.postMessage({ type: 'run', options } satisfies LighthouseWorkerRequest)
    })
    child.on('message', (reply: LighthouseWorkerReply) => {
      if (reply.type === 'phase') {
        onPhase(reply.phase, reply.message)
      } else if (reply.type === 'browser') {
        browserPid = reply.pid
      } else if (reply.type === 'done') {
        settled = true
        resolve({ json: reply.json, html: reply.html })
      } else if (reply.type === 'failed') {
        settled = true
        reject(new Error(reply.message))
      }
    })
    child.once('exit', (code) => {
      proc = null
      if (!settled) {
        // A crashed worker cannot close the Chrome it started.
        killPid(browserPid)
        reject(new Error(`Lighthouse stopped unexpectedly (exit code ${code}).`))
      }
    })
  })

  const cancel = (): void => {
    const child = proc
    if (!child) {
      return
    }
    try {
      child.postMessage({ type: 'cancel' } satisfies LighthouseWorkerRequest)
    } catch {
      // The process is already exiting.
    }
    setTimeout(() => {
      if (proc === child) {
        child.kill()
        killPid(browserPid)
      }
    }, CANCEL_GRACE_MS)
  }

  return { result, cancel }
}
