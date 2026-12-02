import type { CommandSpec } from '../args'
import { GLOBAL_FLAGS } from '../args'

const RUN_NOTES = [
  'Waits up to --timeout seconds (default 300). Exit codes: 0 done, 1 failed or error, 2 still running (run `muster lighthouse status <run-id>`).'
]

export const LIGHTHOUSE_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['lighthouse', 'run'],
    summary: 'Run Lighthouse on a URL in a Muster Lighthouse tab and print the scores',
    usage:
      'muster lighthouse run <url> [--name <title>] [--device mobile|desktop] [--categories performance,accessibility,best-practices,seo] [--timeout <seconds>] [--detach] [--worktree <selector>] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'url',
      'name',
      'device',
      'categories',
      'timeout',
      'detach',
      'worktree'
    ],
    positionalArgs: ['url'],
    notes: [
      'Same as the run_lighthouse MCP tool. The URL must be reachable from the computer running Muster.',
      ...RUN_NOTES
    ],
    examples: [
      'muster lighthouse run https://example.com',
      'muster lighthouse run https://example.com --device desktop --json'
    ]
  },
  {
    path: ['lighthouse', 'status'],
    summary: 'Wait for a Lighthouse run and print its scores, vitals and top insights',
    usage:
      'muster lighthouse status <run-id> [--timeout <seconds>] [--worktree <selector>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'run-id', 'timeout', 'worktree'],
    positionalArgs: ['run-id'],
    notes: RUN_NOTES,
    examples: ['muster lighthouse status 3f2c9a1e-0000-4000-8000-000000000000']
  },
  {
    path: ['lighthouse', 'list'],
    summary: "List this project's Lighthouse runs, newest first",
    usage: 'muster lighthouse list [--url <text>] [--limit <n>] [--worktree <selector>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'url', 'limit', 'worktree'],
    examples: ['muster lighthouse list --url example.com']
  },
  {
    path: ['lighthouse', 'audit'],
    summary: "Print one audit's details from a Lighthouse run",
    usage: 'muster lighthouse audit <run-id> <audit-id> [--worktree <selector>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'run-id', 'audit-id', 'worktree'],
    positionalArgs: ['run-id', 'audit-id'],
    examples: ['muster lighthouse audit <run-id> render-blocking-resources']
  },
  {
    path: ['lighthouse', 'note'],
    summary: 'Add a Markdown note to a Lighthouse run, audit or metric',
    usage:
      'muster lighthouse note <run-id> --markdown <text> [--target run|audit:<id>|metric:<lcp|cls|tbt|inp|fcp|si>] [--author <name>] [--worktree <selector>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'run-id', 'target', 'markdown', 'author', 'worktree'],
    positionalArgs: ['run-id'],
    notes: ['The note shows in the Lighthouse tab under its target. --target defaults to run.'],
    examples: [
      "muster lighthouse note <run-id> --target metric:lcp --markdown 'The hero image loads late.' --author Claude"
    ]
  },
  {
    path: ['lighthouse', 'summary'],
    summary: "Write or replace a Lighthouse run's Summary",
    usage:
      'muster lighthouse summary <run-id> --markdown <text> [--author <name>] [--worktree <selector>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'run-id', 'markdown', 'author', 'worktree'],
    positionalArgs: ['run-id'],
    examples: ["muster lighthouse summary <run-id> --markdown '1. Compress the hero image.'"]
  }
]
