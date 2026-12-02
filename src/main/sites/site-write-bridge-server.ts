// Lets the site-MCP process apply site writes through the running GUI instead of
// writing orca-data.json behind its back.
//
// Why this exists: the MCP server is a second Electron process with its own Store.
// Its writes landed on disk correctly, but the GUI kept a stale `sites` array in
// memory and serializes the WHOLE state on its next save — so any later GUI action
// silently reverted the agent's edit. Worse, deploys started from the app read the
// GUI's in-memory store, so a correct on-disk toggle still ran with the old value.
// Routing writes to the one process that owns the live state removes both.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { randomBytes } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Site, SiteCustomStep } from '../../shared/site-types'
import {
  applyEnvironmentPatches,
  SiteEnvironmentPatchError,
  type SiteEnvironmentPatches
} from './site-environment-patches'
import type {
  PlanAnnotationOpenInput,
  PlanAnnotationResult
} from '../../shared/plan-annotation-types'
import {
  answerSetupBridgeRoute,
  isSetupBridgeRoute,
  type SetupBridgeCallbacks
} from './site-write-bridge-setup-routes'
import {
  answerDraftBridgeRoute,
  DRAFT_BRIDGE_ROUTE,
  type DraftBridgeCallbacks
} from './site-write-bridge-draft-routes'
import {
  answerPagesBridgeRoute,
  PAGES_BRIDGE_ROUTE,
  type PagesBridgeCallbacks
} from './site-write-bridge-pages-routes'
import { planAnnotationOpenInput } from './plan-annotation-open-input'
import {
  answerProjectToolBridgeRoute,
  PROJECT_TOOL_BRIDGE_ROUTE,
  type ProjectToolBridgeCallbacks
} from '../project-tool-data/project-tool-bridge-route'

/** Discovery file the MCP process reads; absent means "no GUI, write to disk". */
export const SITE_WRITE_BRIDGE_FILE_NAME = 'site-write-bridge.json'

export type SiteWriteBridgeEndpoint = {
  port: number
  token: string
  pid: number
}

export type SiteWriteBridgeStore = {
  /** Needed to merge environment patches into the live record. */
  getSite: (siteId: string) => Site | null
  updateSite: (siteId: string, updates: Partial<Omit<Site, 'id'>>) => Site | null
  /** Absent on a store that predates the shared step library. */
  setSiteStepLibrary?: (steps: readonly SiteCustomStep[]) => void
  /** Saves now: the MCP process reads the store file, and the next call in a batch must see this write. */
  flush?: () => void
}

export function siteWriteBridgeFile(userDataPath: string): string {
  return join(userDataPath, SITE_WRITE_BRIDGE_FILE_NAME)
}

type StartArgs = {
  store: SiteWriteBridgeStore
  userDataPath: string
  /** Called after a successful write so the renderer can re-read the site. */
  onSiteChanged?: (site: Site) => void
  /** Stored passwords, which only this process can decrypt. Absent = route off. */
  secrets?: {
    copy: (siteId: string, from: string, to: string) => void
    remove: (siteId: string, environment: string) => void
  }
  /** Opens a review and answers at once with its id. Absent = feature off. */
  onPlanAnnotationRequested?: (
    request: PlanAnnotationOpenInput
  ) => { requestId: string; round: number; pageId?: string } | { error: 'no-window' }
  /** Parks for at most waitMs, then reports the verdict or that it is still pending. */
  onPlanAnnotationCollect?: (
    reviewId: string,
    waitMs: number
  ) => Promise<
    | { status: 'settled'; result: PlanAnnotationResult }
    | { status: 'pending'; openedMs: number }
    | { status: 'unknown' }
  >
} & SetupBridgeCallbacks &
  DraftBridgeCallbacks &
  PagesBridgeCallbacks &
  ProjectToolBridgeCallbacks

export class SiteWriteBridgeServer {
  private server: Server | null = null
  private token = ''
  private endpointFile = ''

  async start(args: StartArgs): Promise<void> {
    if (this.server) {
      return
    }
    this.token = randomBytes(32).toString('hex')
    this.server = createServer((req, res) => {
      void this.handle(req, res, args)
    })
    // Loopback only: this applies writes with no user prompt, so it must never be
    // reachable off the machine.
    await new Promise<void>((resolve, reject) => {
      this.server?.once('error', reject)
      this.server?.listen(0, '127.0.0.1', () => resolve())
    })
    // Why unref: a bridge with no in-flight request must not hold the app open.
    this.server.unref()
    // Why: Node defaults requestTimeout to 300s, which would guillotine a plan review mid-read.
    // The deadline belongs to the review queue (PLAN_ANNOTATION_TIMEOUT_MS), where it is visible.
    this.server.requestTimeout = 0
    const address = this.server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    if (port <= 0) {
      await this.stop()
      throw new Error('site write bridge could not bind a loopback port')
    }
    this.endpointFile = siteWriteBridgeFile(args.userDataPath)
    mkdirSync(dirname(this.endpointFile), { recursive: true })
    const endpoint: SiteWriteBridgeEndpoint = { port, token: this.token, pid: process.pid }
    writeFileSync(this.endpointFile, JSON.stringify(endpoint), { encoding: 'utf-8', mode: 0o600 })
  }

  private async handle(req: IncomingMessage, res: ServerResponse, args: StartArgs): Promise<void> {
    const reply = (status: number, payload: unknown): void => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(payload))
    }
    const isSiteUpdate = req.method === 'POST' && req.url === '/site/update'
    const isLibraryUpdate = req.method === 'POST' && req.url === '/library/update'
    const isPlanAnnotate = req.method === 'POST' && req.url === '/plan/annotate'
    const isPlanCollect = req.method === 'POST' && req.url === '/plan/collect'
    const isSecrets = req.method === 'POST' && req.url === '/site/secrets'
    const setupRoute = req.method === 'POST' && isSetupBridgeRoute(req.url) ? req.url : null
    const isDraftTool = req.method === 'POST' && req.url === DRAFT_BRIDGE_ROUTE
    const isPagesTool = req.method === 'POST' && req.url === PAGES_BRIDGE_ROUTE
    const isProjectTool = req.method === 'POST' && req.url === PROJECT_TOOL_BRIDGE_ROUTE
    if (
      !isSiteUpdate &&
      !isLibraryUpdate &&
      !isPlanAnnotate &&
      !isPlanCollect &&
      !isSecrets &&
      !setupRoute &&
      !isDraftTool &&
      !isPagesTool &&
      !isProjectTool
    ) {
      reply(404, { error: 'not found' })
      return
    }
    if (req.headers['x-muster-site-bridge-token'] !== this.token) {
      reply(401, { error: 'unauthorized' })
      return
    }
    if (isDraftTool || isPagesTool || isProjectTool) {
      try {
        const body = await readJsonBody(req)
        await (isProjectTool
          ? answerProjectToolBridgeRoute(body, reply, args)
          : isPagesTool
            ? answerPagesBridgeRoute(body, reply, args)
            : answerDraftBridgeRoute(body, reply, args))
      } catch (error) {
        reply(500, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
    if (setupRoute) {
      try {
        await answerSetupBridgeRoute(setupRoute, await readJsonBody(req), reply, args)
      } catch (error) {
        reply(500, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
    if (isSecrets) {
      try {
        const body = await readJsonBody(req)
        const siteId = typeof body.siteId === 'string' ? body.siteId : ''
        const secrets = args.secrets
        if (!secrets) {
          reply(404, { error: 'this build cannot change stored passwords' })
          return
        }
        if (siteId === '' || !args.store.getSite(siteId)) {
          reply(404, { error: `no site with id ${siteId}` })
          return
        }
        const copy = body.copy as { from?: unknown; to?: unknown } | undefined
        if (copy && typeof copy.from === 'string' && typeof copy.to === 'string') {
          secrets.copy(siteId, copy.from, copy.to)
        }
        if (typeof body.remove === 'string') {
          secrets.remove(siteId, body.remove)
        }
        reply(200, { ok: true })
      } catch (error) {
        reply(500, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
    if (isPlanCollect) {
      try {
        const body = await readJsonBody(req)
        const collect = args.onPlanAnnotationCollect
        if (!collect) {
          reply(404, { error: 'this build cannot review plans' })
          return
        }
        const reviewId = typeof body.reviewId === 'string' ? body.reviewId : ''
        if (reviewId.length === 0) {
          reply(400, { error: 'reviewId is required' })
          return
        }
        // Parked for waitMs at most. The caller sizes that to its own client timeout, so the HTTP
        // hop must never outlive what the MCP tool call above it can survive.
        const waitMs = typeof body.waitMs === 'number' ? body.waitMs : 0
        reply(200, await collect(reviewId, waitMs))
      } catch (error) {
        reply(500, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
    if (isPlanAnnotate) {
      try {
        const body = await readJsonBody(req)
        const content = typeof body.content === 'string' ? body.content : ''
        if (content.length === 0) {
          reply(400, { error: 'content is required' })
          return
        }
        const open = args.onPlanAnnotationRequested
        if (!open) {
          reply(404, { error: 'this build cannot review plans' })
          return
        }
        // Answered immediately with an id. The verdict is collected on /plan/collect, because an
        // MCP tool call cannot stay open for the minutes a person needs to read a plan.
        // Round and previousContent are the queue's to decide: several transports review the same
        // plan, so a caller cannot be the authority on how many times it has been seen.
        reply(200, open(planAnnotationOpenInput(body, content)))
      } catch (error) {
        reply(500, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
    if (isLibraryUpdate) {
      try {
        const body = await readJsonBody(req)
        if (!Array.isArray(body.steps)) {
          reply(400, { error: 'steps must be an array' })
          return
        }
        const write = args.store.setSiteStepLibrary
        if (!write) {
          reply(404, { error: 'this build cannot write the step library' })
          return
        }
        write(body.steps as SiteCustomStep[])
        args.store.flush?.()
        reply(200, { ok: true })
      } catch (error) {
        reply(500, { error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
    try {
      const body = await readJsonBody(req)
      const siteId = typeof body.siteId === 'string' ? body.siteId : ''
      const updates = (body.updates ?? {}) as Partial<Omit<Site, 'id'>>
      if (siteId === '') {
        reply(400, { error: 'siteId is required' })
        return
      }
      const patches = body.environmentPatches as SiteEnvironmentPatches | undefined
      if (patches && typeof patches === 'object') {
        const live = args.store.getSite(siteId)
        if (!live) {
          reply(404, { error: `no site with id ${siteId}` })
          return
        }
        try {
          // Merged here, into the record this process holds, so nothing unsaved is overwritten.
          updates.environments = applyEnvironmentPatches(live.environments, patches)
        } catch (error) {
          if (error instanceof SiteEnvironmentPatchError) {
            reply(409, { error: error.message })
            return
          }
          throw error
        }
      }
      const site = args.store.updateSite(siteId, updates)
      if (!site) {
        reply(404, { error: `no site with id ${siteId}` })
        return
      }
      args.store.flush?.()
      args.onSiteChanged?.(site)
      reply(200, { site })
    } catch (error) {
      reply(500, { error: error instanceof Error ? error.message : String(error) })
    }
  }

  async stop(): Promise<void> {
    if (this.endpointFile) {
      rmSync(this.endpointFile, { force: true })
      this.endpointFile = ''
    }
    const server = this.server
    this.server = null
    this.token = ''
    if (!server) {
      return
    }
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(chunk as Buffer)
  }
  const raw = Buffer.concat(chunks).toString('utf-8')
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
}

export const siteWriteBridgeServer = new SiteWriteBridgeServer()
