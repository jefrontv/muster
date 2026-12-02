// Lighthouse for agents: run a test the user watches in a tab, read results compactly, and annotate them.
import { LIGHTHOUSE_CATEGORIES } from '../../../shared/lighthouse-types'
import { readNumber, readString } from './site-mcp-arguments'
import type { SiteMcpTool } from './site-mcp-context'
import { HOLD_DEFAULT_SECONDS, HOLD_MAX_SECONDS } from './site-mcp-held-wait'
import { callProjectToolOp, holdLighthouseRun } from './site-mcp-project-tool-bridge'
import { objectSchema } from './site-mcp-schemas'

const RUN_ID = { type: 'string' }

export const SITE_MCP_LIGHTHOUSE_TOOLS: readonly SiteMcpTool[] = [
  {
    name: 'run_lighthouse',
    description:
      'Run Lighthouse in a Muster tab the user watches; returns scores, vitals and top insights. Pass run_id instead of url to keep waiting on a run.',
    inputSchema: objectSchema({
      url: { type: 'string' },
      name: { type: 'string', description: 'Short tab title, e.g. "Home (mobile)".' },
      run_id: RUN_ID,
      device: { type: 'string', enum: ['mobile', 'desktop'] },
      categories: { type: 'array', items: { type: 'string', enum: [...LIGHTHOUSE_CATEGORIES] } },
      wait_seconds: { type: 'integer', description: `Default ${HOLD_DEFAULT_SECONDS}.` }
    }),
    // Holds for up to wait_seconds, like the review tools.
    concurrent: true,
    run: async (context, args) => {
      const waitSeconds = readNumber(args, 'wait_seconds', HOLD_DEFAULT_SECONDS, HOLD_MAX_SECONDS)
      const resumeId = readString(args, 'run_id')
      if (resumeId) {
        return holdLighthouseRun(context, resumeId, waitSeconds)
      }
      const { wait_seconds: _wait, run_id: _run, ...startArgs } = args
      const started = await callProjectToolOp(context, 'start_lighthouse', startArgs)
      const result = await holdLighthouseRun(context, String(started.run_id ?? ''), waitSeconds)
      return { ...result, tab: started.tab }
    }
  },
  {
    name: 'list_lighthouse_runs',
    description: "This project's Lighthouse runs, newest first.",
    inputSchema: objectSchema({ url: { type: 'string' }, limit: { type: 'integer' } }),
    run: (context, args) => callProjectToolOp(context, 'list_lighthouse_runs', args)
  },
  {
    name: 'get_lighthouse_audit',
    description: "One audit's details from a Lighthouse run (first 15 items).",
    inputSchema: objectSchema({ run_id: RUN_ID, audit_id: { type: 'string' } }, [
      'run_id',
      'audit_id'
    ]),
    run: (context, args) => callProjectToolOp(context, 'get_lighthouse_audit', args)
  },
  {
    name: 'add_lighthouse_note',
    description: 'Add a Markdown note to a Lighthouse run, audit or metric.',
    inputSchema: objectSchema(
      {
        run_id: RUN_ID,
        target: {
          type: 'string',
          description: 'run | audit:<id> | metric:<lcp|cls|tbt|inp|fcp|si>'
        },
        markdown: { type: 'string' }
      },
      ['run_id', 'target', 'markdown']
    ),
    run: (context, args) => callProjectToolOp(context, 'add_lighthouse_note', args)
  },
  {
    name: 'set_lighthouse_summary',
    description: "Write or replace a Lighthouse run's Summary in Markdown.",
    inputSchema: objectSchema({ run_id: RUN_ID, markdown: { type: 'string' } }, [
      'run_id',
      'markdown'
    ]),
    run: (context, args) => callProjectToolOp(context, 'set_lighthouse_summary', args)
  }
]
