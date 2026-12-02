// Runs one Lighthouse test in an Electron utility process, so its CPU-heavy trace work never blocks the main process.
import { existsSync } from 'node:fs'
import type { LighthouseRunOptions } from '../../shared/lighthouse-types'
import { findLighthouseBrowser, LIGHTHOUSE_NO_BROWSER_MESSAGE } from './lighthouse-browser-path'
import {
  lighthouseFlags,
  lighthousePhaseForStatus,
  lighthouseRuntimeErrorMessage
} from './lighthouse-run-settings'
import type { LighthouseWorkerReply, LighthouseWorkerRequest } from './lighthouse-worker-messages'

type ParentPort = {
  on: (event: 'message', listener: (event: { data: unknown }) => void) => void
  postMessage: (message: unknown) => void
}

type LaunchedBrowser = { pid: number; port: number; kill: () => void }

type LighthouseResult = { report: string | string[] } | undefined

type LighthouseModule = {
  default: (url: string, flags: object, config?: object) => Promise<LighthouseResult>
  desktopConfig: object
}

type LighthouseLogger = {
  events: {
    on: (event: 'status', listener: (args: unknown[]) => void) => void
    off: (event: 'status', listener: (args: unknown[]) => void) => void
  }
}

const CHROME_FLAGS = [
  '--headless=new',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--mute-audio'
]

const parentPort = (process as unknown as { parentPort?: ParentPort }).parentPort
let browser: LaunchedBrowser | null = null
let cancelled = false

function send(reply: LighthouseWorkerReply): void {
  parentPort?.postMessage(reply)
}

function killBrowser(): void {
  try {
    browser?.kill()
  } catch {
    // Already gone.
  }
  browser = null
}

async function launchBrowser(): Promise<LaunchedBrowser> {
  const launcher = await import('chrome-launcher')
  let launcherInstalls: string[] = []
  try {
    launcherInstalls = launcher.Launcher.getInstallations()
  } catch {
    // chrome-launcher throws on platforms it does not know; the fallback list still applies.
  }
  const chromePath = findLighthouseBrowser({
    platform: process.platform,
    env: process.env,
    launcherInstalls,
    exists: existsSync
  })
  if (!chromePath) {
    throw new Error(LIGHTHOUSE_NO_BROWSER_MESSAGE)
  }
  return launcher.launch({
    chromePath,
    chromeFlags: CHROME_FLAGS,
    logLevel: 'silent',
    handleSIGINT: false
  })
}

async function runLighthouse(options: LighthouseRunOptions): Promise<void> {
  send({ type: 'phase', phase: 'launching', message: 'Starting Chrome' })
  browser = await launchBrowser()
  send({ type: 'browser', pid: browser.pid })
  if (cancelled) {
    return
  }
  const lighthouse = (await import('lighthouse')) as unknown as LighthouseModule
  const logger = (await import('lighthouse-logger')).default as unknown as LighthouseLogger
  let phase = 'launching'
  const onStatus = (args: unknown[]): void => {
    const next = lighthousePhaseForStatus(String(args[1] ?? ''))
    if (next && next !== phase) {
      phase = next
      send({
        type: 'phase',
        phase: next,
        message: next === 'loading' ? 'Loading the page' : 'Running audits'
      })
    }
  }
  logger.events.on('status', onStatus)
  try {
    const result = await lighthouse.default(
      options.url,
      lighthouseFlags(options, browser.port),
      options.device === 'desktop' ? lighthouse.desktopConfig : undefined
    )
    const [json, html] = Array.isArray(result?.report) ? result.report : []
    if (!json || !html) {
      throw new Error('Lighthouse finished without a report.')
    }
    send({ type: 'done', json, html })
  } finally {
    logger.events.off('status', onStatus)
  }
}

function failureMessage(error: unknown): string {
  if (error instanceof Error) {
    const coded = error as Error & { code?: string; friendlyMessage?: string }
    return lighthouseRuntimeErrorMessage({
      code: coded.code,
      message: coded.friendlyMessage ?? error.message
    })
  }
  return String(error)
}

parentPort?.on('message', (event) => {
  const request = event.data as LighthouseWorkerRequest
  if (request.type === 'cancel') {
    cancelled = true
    killBrowser()
    process.exit(0)
  }
  if (request.type === 'run') {
    void runLighthouse(request.options)
      .catch((error: unknown) => send({ type: 'failed', message: failureMessage(error) }))
      .finally(() => {
        killBrowser()
        // Let the last message flush before the process goes.
        setTimeout(() => process.exit(0), 100)
      })
  }
})
