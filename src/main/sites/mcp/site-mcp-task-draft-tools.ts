// ActiveCollab tasks an agent queues for the user to review and create in Muster.
// Agents never create: the task only exists once the user clicks Create.
import { SiteMcpToolError } from './site-mcp-arguments'
import type { SiteMcpTool } from './site-mcp-context'
import { objectSchema } from './site-mcp-schemas'

const DAY = { type: 'string', description: 'YYYY-MM-DD; "" clears.' }

const FIELDS = {
  name: { type: 'string' },
  body_html: { type: 'string', description: 'ActiveCollab HTML.' },
  task_list: { type: 'string', description: 'List id or exact name; omit for the default.' },
  assignee_id: { type: 'number' },
  labels: { type: 'array', items: { type: 'string' } },
  start_on: DAY,
  due_on: DAY,
  hidden_from_clients: { type: 'boolean' },
  attachments: {
    type: 'array',
    items: { type: 'string' },
    description:
      "Paths in cwd or Downloads. Replaces your files, keeps the user's; [] removes yours."
  }
}

export const SITE_MCP_TASK_DRAFT_TOOLS: readonly SiteMcpTool[] = [
  {
    name: 'queue_task_draft',
    description:
      'Queue a new ActiveCollab task for the user to review and create in Muster. Never creates. Each call makes a new draft; use amend_task_draft to change one.',
    inputSchema: objectSchema({ project_id: { type: 'number' }, ...FIELDS }, [
      'project_id',
      'name'
    ]),
    run: (context, args) => taskDraftTool(context, 'queue_task', args)
  },
  {
    name: 'list_task_drafts',
    description: 'List task drafts. status all adds created ones with created_task_id.',
    inputSchema: objectSchema({
      project_id: { type: 'number' },
      status: { type: 'string', enum: ['waiting', 'all'] }
    }),
    run: (context, args) => taskDraftTool(context, 'list_tasks', args)
  },
  {
    name: 'amend_task_draft',
    description: "Change a waiting task draft's fields; omitted fields stay.",
    inputSchema: objectSchema(
      {
        draft: { type: 'string', description: 'Id or number.' },
        ...FIELDS,
        note: { type: 'string' },
        base_version: { type: 'number' }
      },
      ['draft']
    ),
    run: (context, args) => taskDraftTool(context, 'amend_task', args)
  },
  {
    name: 'discard_task_draft',
    description:
      'Discard a waiting or queued task draft so it is never created. Use when the user asks or the task is no longer needed.',
    inputSchema: objectSchema({ draft: { type: 'string', description: 'Id or number.' } }, [
      'draft'
    ]),
    run: (context, args) => taskDraftTool(context, 'discard_task', args)
  }
]

function taskDraftTool(
  context: Parameters<SiteMcpTool['run']>[0],
  op: 'queue_task' | 'list_tasks' | 'amend_task' | 'discard_task',
  args: Record<string, unknown>
): Promise<unknown> {
  if (!context.taskDraftTool) {
    throw new SiteMcpToolError('This Muster build cannot queue task drafts.')
  }
  return context.taskDraftTool(op, args)
}
