import { describe, expect, it, vi } from 'vitest'
import { join } from 'node:path'
import type { SiteActiveRun, SiteRun } from '../../../shared/site-run-types'
import { CUSTOM_STEP_SCRIPT_DIR, SITE_LOCAL_STACKS } from '../../../shared/site-types'
import { listSiteMcpToolDescriptors, SITE_MCP_TOOLS } from './site-mcp-tools'
import { SITE_MCP_PAGES_TOOLS } from './site-mcp-pages-tools'
import {
  acfState,
  call,
  createFakeContext,
  DB_SECRET,
  environment,
  PERSISTED_RUN,
  RUN_ID,
  siteRecord,
  SSH_SECRET
} from './site-mcp-fake-context'

vi.mock('../../lib/stream-command', () => ({
  streamCommand: vi.fn(async () => ({
    code: 0,
    stdout:
      '{"ok":true,"home":"https://acme.local","acf_version":"6.3.0","warnings":[],"results":[]}',
    stderr: '',
    timedOut: false,
    truncated: false,
    stoppedEarly: false
  }))
}))

/** Every tool, with arguments that exercise its happy path against the fixture. */
acfState.save({
  kind: 'revert',
  site_id: 'site-1',
  location: 'remote',
  environment: 'main',
  target: { kind: 'option' },
  summary: '1 field, 0 row ops on kind option',
  digests: { hero_title: 'aaa' },
  payload: { target: { kind: 'option' }, fields: [{ path: 'hero_title', value: 'Old' }] }
})
const CENSUS_SNAPSHOT = acfState.save({
  kind: 'snapshot',
  site_id: 'site-1',
  location: 'remote',
  environment: 'main',
  target: { kind: 'option' },
  summary: '1 root',
  digests: { hero_title: 'aaa' },
  payload: {
    ok: true,
    target: { kind: 'option' },
    roots: { hero_title: 'Old' },
    digests: { hero_title: 'aaa' },
    target_digest: 'root'
  }
})

const TOOL_ARGUMENTS: Record<string, Record<string, unknown>> = {
  list_sites: {},
  find_sites: { hostname: 'acme' },
  workspace_overview: {},
  get_git_status: {},
  get_deployment_status: {},
  get_deployment_config: {},
  list_deployment_toggles: {},
  set_deployment_toggles: { toggles: { export_database: false } },
  set_deployment_fields: {
    fields: { hostname: 'new.example.com', notes: 'touched' }
  },
  list_environments: {},
  create_environment: { name: 'qa', copy_from: 'main' },
  duplicate_environment: { source: 'main', new_name: 'qa2' },
  rename_environment: { old_name: 'staging', new_name: 'stage' },
  delete_environment: { name: 'staging', confirm: true },
  get_resolved_environment: {},
  which_env_for_branch: { branch_name: 'staging' },
  preview_run: { group: 'deploy' },
  run_import_functions: { env: 'main' },
  run_deploy_functions: { env: 'main' },
  run_ssh_command: { command: 'true', env: 'main' },
  run_wp_cli: { args: ['core', 'version'] },
  run_remote_wp_cli: { args: ['core', 'version'], env: 'main' },
  get_wp_fields: {
    location: 'remote',
    env: 'main',
    target: { kind: 'option' },
    fields: ['hero_title']
  },
  update_wp_fields: {
    location: 'remote',
    env: 'main',
    target: { kind: 'option' },
    fields: [{ path: 'hero_title', value: 'Hello' }]
  },
  wp_eval_file: { location: 'remote', env: 'main', php: '<?php echo "ok";' },
  list_wp_reverts: {},
  snapshot_wp_fields: { location: 'remote', env: 'main', target: { kind: 'option' } },
  restore_wp_fields: { token: CENSUS_SNAPSHOT.token, env: 'main' },
  list_recent_runs: {},
  get_run_log: { run_id: RUN_ID },
  list_jobs: {},
  get_job_status: { job_id: RUN_ID },
  cancel_job: { job_id: RUN_ID },
  list_custom_steps: {},
  create_custom_step: {
    name: 'Purge CDN',
    command: 'echo purge',
    group: 'deploy',
    runs_on: 'local'
  },
  update_custom_step: { step: 'step-1', name: 'Warm the cache again' },
  remove_custom_step: { step: 'step-1' },
  copy_custom_step: { from_site: 'Acme', step: 'step-1' },
  promote_custom_step: { step: 'step-1' },
  install_library_step: { library_step: 'library-1' },
  remove_library_step: { library_step: 'library-1' },
  get_site_pipelines: {},
  // Muster-native, not an ocsites port — the census covers the whole table, not just the migration.
  annotate_plan: { content: '# Plan\n\nDo the thing.' },
  queue_task_comment: { project_id: 1, task_id: 2, body_html: '<p>Done.</p>' },
  list_comment_drafts: {},
  amend_comment_draft: { draft: '1', body_html: '<p>Shorter.</p>' },
  discard_comment_draft: { draft: '1' },
  list_pages: {},
  search_pages: { query: 'launch' },
  grep_pages: { query: 'launch' },
  read_page: { page: 'Launch' },
  create_page: { title: 'Launch' },
  update_page: { page: 'Launch', base_revision: 1, markdown: 'x' },
  edit_page: { page: 'Launch', old_text: 'a', new_text: 'b' },
  append_to_page: { page: 'Launch', markdown: 'x' },
  check_page_items: { page: 'Launch', check: ['Ship'] },
  move_page: { page: 'Launch' },
  archive_page: { page: 'Launch' },
  restore_page: { page: 'Launch' },
  list_page_comments: { page: 'Launch' },
  reply_page_comment: { thread: 'c_1', body: 'Done' },
  resolve_page_comment: { thread: 'c_1' },
  query_database: { database: 'Tasks' },
  set_page_properties: { page: 'Tasks/Write docs', properties: { Status: 'Done' } },
  make_database: { page: 'Tasks' },
  related_pages: { page: 'Launch' },
  list_page_tags: {},
  page_blocks: {},
  diagram_shapes: {},
  read_diagram: { page: 'Map' },
  edit_diagram: { page: 'Map', add: [{ label: 'A' }] },
  render_diagram: { page: 'Map' },
  attach_page_file: { path: '/tmp/shot.png' },
  collect_plan_review: { review_id: 'r1' },
  collect_setup_approval: { approval_id: 'approval-1', wait_seconds: 0 },
  list_projects: {},
  list_clone_sources: {},
  discover_site_folders: {},
  get_setup_plan: {},
  detect_local_stack: {},
  create_project: { clone_url: 'git@bitbucket.org:efront/acme.git' },
  update_project: { project: 'acme', name: 'Acme' },
  remove_project: { project: 'acme' },
  create_worktree: { project: 'acme', name: 'fix-header' },
  register_site: { path: '/Sites/new-site' },
  configure_site: { environments: [{ name: 'main', fields: { hostname: 'acme.example.com' } }] },
  add_site_root: { path: '/Sites' },
  request_site_secret: { env: 'main', kind: 'ssh' },
  open_site_setup: { clone_url: 'git@bitbucket.org:efront/acme.git' },
  wait_for_site_setup: { setup_id: 'setup-1', wait_seconds: 0 },
  set_up_local_site: { stack: 'ddev', domain: 'acme.ddev.site' },
  get_setup_job: { job_id: 'job-1' },
  import_site_config: { source: 'ocsites' },
  // Absolute paths on both sides: the census invokes every tool, and a relative path is refused.
  upload_files: { files: [{ local: '/tmp/muster-census.txt', remote: '/tmp/muster-census.txt' }] },
  download_files: {
    files: [{ local: '/tmp/muster-census.txt', remote: '/tmp/muster-census.txt' }]
  },
  queue_task_draft: { project_id: 1, name: 'Hero spacing' },
  list_task_drafts: {},
  amend_task_draft: { draft: '1', name: 'Hero spacing' },
  discard_task_draft: { draft: '1' },
  open_request: { method: 'GET', url: 'https://acme.example.com/wp-json/' },
  run_lighthouse: { url: 'https://acme.example.com', wait_seconds: 0 },
  list_lighthouse_runs: {},
  list_requests: {},
  set_request_environment: { name: 'Local' },
  save_requests: { requests: [{ method: 'GET', url: 'https://acme.example.com/' }] },
  request_folders: { action: 'list' },
  // Reads a file in cwd; the census only checks it leaks nothing (a real file is tested below).
  import_http_file: { path: 'api.http' },
  get_lighthouse_audit: { run_id: 'run-1', audit_id: 'render-blocking-resources' },
  add_lighthouse_note: { run_id: 'run-1', target: 'run', markdown: 'x' },
  set_lighthouse_summary: { run_id: 'run-1', markdown: 'x' },
  show_tools: { groups: ['requests'] }
}

describe('site MCP tool table', () => {
  it('exposes every ocsites tool name exactly once', () => {
    const names = SITE_MCP_TOOLS.map((tool) => tool.name)
    expect(new Set(names).size).toBe(names.length)
    expect(names.sort()).toEqual(Object.keys(TOOL_ARGUMENTS).sort())
  })

  it('advertises a closed object schema with a description for every tool', () => {
    for (const tool of SITE_MCP_TOOLS) {
      expect(tool.description.length, tool.name).toBeGreaterThan(20)
      expect(tool.inputSchema.type, tool.name).toBe('object')
      expect(tool.inputSchema.additionalProperties, tool.name).toBe(false)
      expect(Array.isArray(tool.inputSchema.required), tool.name).toBe(true)
      for (const required of tool.inputSchema.required) {
        expect(Object.keys(tool.inputSchema.properties), tool.name).toContain(required)
      }
      for (const property of Object.values(tool.inputSchema.properties)) {
        expect(typeof (property as { type?: unknown }).type, tool.name).toBe('string')
      }
    }
  })

  it('keeps the full tools/list schema payload within a tight byte budget', () => {
    const pages = new Set(SITE_MCP_PAGES_TOOLS.map((tool) => tool.name))
    // show_tools only appears in the short list, which is far below this.
    const all = listSiteMcpToolDescriptors().filter((tool) => tool.name !== 'show_tools')
    const bytes = (tools: typeof all): number => Buffer.byteLength(JSON.stringify(tools), 'utf8')
    // Pages tools only appear once the user turns Pages on, so they get their own budget.
    // The four task draft tools take about 2.3 KB of this, the two discard tools about 0.7 KB, the eleven Requests and Lighthouse tools about 5 KB.
    expect(bytes(all.filter((tool) => !pages.has(tool.name)))).toBeLessThan(56_000)
    // Twenty-six pages tools (four for diagrams, three for comments, one each for Trash and grep), each with the project selector and argument aliases.
    expect(bytes(all.filter((tool) => pages.has(tool.name)))).toBeLessThan(15_500)
  })
})

describe('read tools against a fake store', () => {
  it('round-trips a site through list_sites', async () => {
    const { payload } = await call(createFakeContext(), 'list_sites', {})
    expect(payload).toMatchObject({
      ok: true,
      count: 1,
      sites: [
        {
          name: 'Acme',
          path: '/Sites/acme',
          branch: 'main',
          resolved_environment: 'main',
          environments: ['main', 'staging']
        }
      ]
    })
  })

  it('tells an agent where to write a step script, and flags one that is not there', async () => {
    const context = createFakeContext()
    const { payload: listed } = await call(context, 'list_custom_steps')
    // Answered here so an agent never has to guess the directory or call list_sites first.
    expect(listed.script_dir).toBe(join('/Sites/acme', CUSTOM_STEP_SCRIPT_DIR))

    const { payload: created } = await call(context, 'create_custom_step', {
      name: 'Purge CDN',
      script_path: `${CUSTOM_STEP_SCRIPT_DIR}/purge.sh`,
      group: 'deploy',
      runs_on: 'remote'
    })

    // The fixture site has no checkout on disk, which is exactly the mistake worth catching now
    // rather than partway through a deploy.
    expect(created.created).toMatchObject({
      script_path: `${CUSTOM_STEP_SCRIPT_DIR}/purge.sh`,
      script_exists: false,
      script_missing_create_file_at: join('/Sites/acme', CUSTOM_STEP_SCRIPT_DIR, 'purge.sh')
    })
  })

  it('resolves an omitted site from the working directory', async () => {
    const { payload } = await call(createFakeContext(), 'get_deployment_status', {})
    expect(payload).toMatchObject({
      ok: true,
      site: 'Acme',
      path: '/Sites/acme'
    })
  })

  it('reports a missing site rather than throwing', async () => {
    const outcome = await call(createFakeContext(), 'get_deployment_status', {
      site: 'nope'
    })
    expect(outcome.isError).toBe(true)
    expect(outcome.payload).toMatchObject({ ok: false })
    expect(String(outcome.payload.error)).toContain('nope')
  })

  it('reports password presence as booleans only', async () => {
    const { payload } = await call(createFakeContext(), 'get_deployment_config', {})
    expect(payload.passwords_set).toEqual({
      password: true,
      db_password: true
    })
    expect(payload.fields).toMatchObject({
      hostname: 'acme.example.com',
      db_user: 'root'
    })
    expect(payload.fields).not.toHaveProperty('password')
    expect(payload.fields).not.toHaveProperty('db_password')
  })
})

describe('password redaction', () => {
  it('never returns a password value from any tool, on success or failure', async () => {
    for (const [name, args] of Object.entries(TOOL_ARGUMENTS)) {
      const outcome = await call(createFakeContext(), name, args)
      expect(outcome.text, `${name} leaked a secret`).not.toContain(SSH_SECRET)
      expect(outcome.text, `${name} leaked a secret`).not.toContain(DB_SECRET)
      if (name !== 'import_http_file') {
        expect(outcome.isError, `${name} failed: ${outcome.text}`).toBe(false)
      }
    }
  })

  it('keeps secrets out of responses when the branch matches nothing', async () => {
    const context = createFakeContext([siteRecord()], {
      branch: 'feature/login'
    })
    for (const [name, args] of Object.entries(TOOL_ARGUMENTS)) {
      const outcome = await call(context, name, args)
      expect(outcome.text, `${name} leaked a secret`).not.toContain(SSH_SECRET)
      expect(outcome.text, `${name} leaked a secret`).not.toContain(DB_SECRET)
    }
  })

  it('refuses to set a password field instead of silently ignoring it', async () => {
    const outcome = await call(createFakeContext(), 'set_deployment_fields', {
      fields: { password: 'letmein', hostname: 'x.example.com' }
    })
    expect(outcome.isError).toBe(true)
    expect(String(outcome.payload.error)).toContain('Refusing to set password fields')
    expect(outcome.payload.refused_keys).toEqual(['password'])
  })

  it('does not apply any field when one key is refused', async () => {
    const context = createFakeContext()
    await call(context, 'set_deployment_fields', {
      fields: { db_password: 'letmein', notes: 'should not be written' }
    })
    expect(context.store.getSite('site-1')?.notes).toBe('')
  })

  // muster#30: the choice list was a copy that predated agent-local.
  it.each(SITE_LOCAL_STACKS)(
    'sets local_stack to %s like the settings screen can',
    async (stack) => {
      const context = createFakeContext()
      const outcome = await call(context, 'set_deployment_fields', {
        fields: { local_stack: stack }
      })
      expect(outcome.isError).not.toBe(true)
      expect(context.store.getSite('site-1')?.localStack).toBe(stack)
    }
  )
})

describe('the accidental-production guard', () => {
  const unmatchedBranch = { branch: 'feature/login' }

  it('refuses a misspelled argument instead of deploying to the inferred environment', async () => {
    const context = createFakeContext([siteRecord()])
    const { payload, isError } = await call(context, 'run_deploy_functions', {
      environment: 'staging'
    })
    expect(isError).toBe(true)
    expect(String(payload.error)).toContain(
      'Unknown argument(s) for run_deploy_functions: environment'
    )
    expect(payload.valid_keys).toContain('env')
    expect(context.started).toHaveLength(0)
  })

  it('refuses a deploy off an unmatched branch and returns the preview', async () => {
    const context = createFakeContext([siteRecord()], unmatchedBranch)
    const { payload } = await call(context, 'run_deploy_functions', {})
    expect(payload).toMatchObject({
      ok: false,
      blocked: true,
      needs_confirmation: true,
      resolved_environment: 'main',
      blocked_by: ['unmatched-branch'],
      preview: {
        group: 'deploy',
        environment: 'main',
        remote_target: 'deploy@acme.example.com:public_html',
        steps: [
          { key: 'git_pull_on_server', enabled: false },
          { key: 'clear_server_cache' },
          { key: 'deploy_themes', enabled: true }
        ]
      }
    })
    expect(context.started).toHaveLength(0)
  })

  it('starts the run when confirm overrides the unmatched branch', async () => {
    const context = createFakeContext([siteRecord()], unmatchedBranch)
    const { payload } = await call(context, 'run_deploy_functions', {
      confirm: true
    })
    expect(payload).toMatchObject({
      ok: true,
      started: true,
      environment: 'main'
    })
    expect(context.started).toEqual([
      {
        siteId: 'site-1',
        siteName: 'Acme',
        group: 'deploy',
        environment: 'main',
        branch: 'feature/login'
      }
    ])
  })

  it('accepts an explicit env without confirm, because that is a deliberate choice', async () => {
    const context = createFakeContext([siteRecord()], unmatchedBranch)
    const { payload } = await call(context, 'run_import_functions', {
      env: 'main'
    })
    expect(payload).toMatchObject({
      ok: true,
      started: true,
      environment: 'main'
    })
  })

  it('confirm cannot override a missing SSH credential', async () => {
    const context = createFakeContext([siteRecord()], {
      ...unmatchedBranch,
      sshEnvironments: []
    })
    const { payload } = await call(context, 'run_deploy_functions', {
      confirm: true
    })
    expect(payload).toMatchObject({
      ok: false,
      blocked: true,
      needs_confirmation: false
    })
    expect(payload.blocked_by).toContain('missing-ssh-credentials')
    expect(String(payload.message)).toContain('cannot be set over MCP')
    expect(context.started).toHaveLength(0)
  })

  it('confirm cannot override a missing checkout', async () => {
    const context = createFakeContext([siteRecord()], { pathExists: false })
    const { payload } = await call(context, 'run_import_functions', {
      confirm: true
    })
    expect(payload.blocked_by).toContain('missing-path')
    expect(context.started).toHaveLength(0)
  })

  it('confirm cannot override an empty step list', async () => {
    const site = siteRecord({ environments: { main: environment() } })
    const context = createFakeContext([site], { branch: 'main' })
    const { payload } = await call(context, 'run_deploy_functions', {
      confirm: true
    })
    expect(payload.blocked_by).toEqual(['no-steps-selected'])
    expect(context.started).toHaveLength(0)
  })

  it('rejects an env that does not exist rather than falling back', async () => {
    const context = createFakeContext()
    const outcome = await call(context, 'run_deploy_functions', {
      env: 'production'
    })
    expect(outcome.isError).toBe(true)
    expect(outcome.payload.available_environments).toEqual(['main', 'staging'])
    expect(context.started).toHaveLength(0)
  })

  it("treats the string 'false' as a refusal, not as truthy confirmation", async () => {
    const context = createFakeContext([siteRecord()], unmatchedBranch)
    const { payload } = await call(context, 'run_deploy_functions', {
      confirm: 'false'
    })
    expect(payload.blocked).toBe(true)
    expect(context.started).toHaveLength(0)
  })
})

describe('config writes', () => {
  it('applies a toggle by its ocsites snake_case key', async () => {
    const context = createFakeContext()
    const { payload } = await call(context, 'set_deployment_toggles', {
      toggles: { clear_server_cache: true }
    })
    expect(payload.deploy_toggles).toMatchObject({ clear_server_cache: true })
    expect(context.store.getSite('site-1')?.environments.main?.clearServerCache).toBe(true)
  })

  it('accepts the camelCase alias for the same toggle', async () => {
    const context = createFakeContext()
    await call(context, 'set_deployment_toggles', {
      toggles: { clearServerCache: true }
    })
    expect(context.store.getSite('site-1')?.environments.main?.clearServerCache).toBe(true)
  })

  it('writes to the explicitly requested environment, not the resolved one', async () => {
    const context = createFakeContext()
    const { payload } = await call(context, 'set_deployment_toggles', {
      env: 'staging',
      toggles: { deploy_themes: true }
    })
    expect(payload.environment).toBe('staging')
    expect(context.store.getSite('site-1')?.environments.staging?.deployThemes).toBe(true)
    expect(context.store.getSite('site-1')?.environments.main?.deployThemes).toBe(true)
  })

  it('rejects an unknown toggle without saving anything', async () => {
    const context = createFakeContext()
    const outcome = await call(context, 'set_deployment_toggles', {
      toggles: { clear_server_cache: true, teleport: true }
    })
    expect(outcome.isError).toBe(true)
    expect(String(outcome.payload.error)).toContain('teleport')
    expect(context.store.getSite('site-1')?.environments.main?.clearServerCache).toBe(false)
  })

  it('routes site-level and environment-level fields to the right record', async () => {
    const context = createFakeContext()
    await call(context, 'set_deployment_fields', {
      fields: { local_domain: 'acme.test', root_path: 'www' }
    })
    const site = context.store.getSite('site-1')
    expect(site?.localDomain).toBe('acme.test')
    expect(site?.environments.main?.rootPath).toBe('www')
  })
})

describe('environment CRUD', () => {
  it('carries stored secrets across a rename and drops the old ones', async () => {
    const context = createFakeContext()
    const { payload } = await call(context, 'rename_environment', {
      old_name: 'staging',
      new_name: 'stage'
    })
    expect(payload.renamed).toEqual({ from: 'staging', to: 'stage' })
    expect(context.secretMoves).toEqual(['copy:staging->stage', 'delete:staging'])
    expect(Object.keys(context.store.getSite('site-1')?.environments ?? {})).toEqual([
      'main',
      'stage'
    ])
  })

  it('takes the new environment back out when its passwords cannot be copied', async () => {
    const context = createFakeContext()
    context.copyEnvironmentSecrets = () => {
      throw new Error('OS encryption is unavailable')
    }
    const outcome = await call(context, 'duplicate_environment', { source: 'main', new_name: 'qa' })
    expect(outcome.isError).toBe(true)
    expect(String(outcome.payload.error)).toContain("Environment 'qa' was not created")
    expect(Object.keys(context.store.getSite('site-1')?.environments ?? {})).not.toContain('qa')
  })

  it('puts the old name back when a rename cannot move the passwords', async () => {
    const context = createFakeContext()
    context.copyEnvironmentSecrets = () => {
      throw new Error('OS encryption is unavailable')
    }
    const outcome = await call(context, 'rename_environment', {
      old_name: 'staging',
      new_name: 'stage'
    })
    expect(outcome.isError).toBe(true)
    expect(Object.keys(context.store.getSite('site-1')?.environments ?? {})).toEqual([
      'main',
      'staging'
    ])
  })

  it('seeds a duplicate from its source, including the stored secrets', async () => {
    const context = createFakeContext()
    await call(context, 'duplicate_environment', {
      source: 'main',
      new_name: 'qa'
    })
    const site = context.store.getSite('site-1')
    expect(site?.environments.qa?.hostname).toBe('acme.example.com')
    expect(context.secretMoves).toEqual(['copy:main->qa'])
  })

  it('refuses to delete an environment without confirm and shows what would go', async () => {
    const context = createFakeContext()
    const { payload } = await call(context, 'delete_environment', {
      name: 'staging'
    })
    expect(payload).toMatchObject({
      ok: false,
      blocked: true,
      needs_confirmation: true
    })
    expect(payload.would_delete).toMatchObject({
      name: 'staging',
      ssh_password_set: false
    })
    expect(context.store.getSite('site-1')?.environments.staging).toBeDefined()
  })

  it('refuses to delete the last environment even with confirm', async () => {
    const context = createFakeContext([siteRecord({ environments: { main: environment() } })])
    const outcome = await call(context, 'delete_environment', {
      name: 'main',
      confirm: true
    })
    expect(outcome.isError).toBe(true)
    expect(String(outcome.payload.error)).toContain('only environment')
  })

  it('predicts a branch resolution without touching the checkout', async () => {
    const { payload } = await call(createFakeContext(), 'which_env_for_branch', {
      branch_name: 'staging'
    })
    expect(payload).toMatchObject({
      resolved_environment: 'staging',
      requires_confirmation: false
    })
    expect(String(payload.resolution_reason)).toContain('matches env name')
  })
})

describe('jobs and run history', () => {
  it('locates a persisted run by id without being told its site', async () => {
    const { payload } = await call(createFakeContext(), 'get_job_status', {
      job_id: RUN_ID
    })
    expect(payload).toMatchObject({
      ok: true,
      job_id: RUN_ID,
      status: 'succeeded',
      live: false
    })
    expect(payload.duration_seconds).toBe(4)
  })

  it('reports an unknown job instead of throwing', async () => {
    const outcome = await call(createFakeContext(), 'get_job_status', {
      job_id: 'missing'
    })
    expect(outcome.payload).toEqual({
      ok: false,
      error: 'Job not found: missing'
    })
  })

  it('refuses to cancel a run owned by another process', async () => {
    const context = createFakeContext([
      siteRecord({
        environments: { main: environment({ deployThemes: true }) }
      })
    ])
    const foreign: SiteRun = {
      ...PERSISTED_RUN,
      status: 'running',
      endedAt: null
    }
    const outcome = await call(
      {
        ...context,
        readRunLog: () => ({
          run: foreign,
          lines: [],
          truncatedEarlier: 0,
          firstErrorIndex: -1
        })
      },
      'cancel_job',
      { job_id: RUN_ID }
    )
    expect(outcome.payload.ok).toBe(false)
    expect(String(outcome.payload.error)).toContain('another Muster process')
    expect(context.cancelled).toHaveLength(0)
  })

  it('cancels a live run through the run service', async () => {
    const live: SiteActiveRun = {
      run: { ...PERSISTED_RUN, status: 'running', endedAt: null },
      progress: null
    }
    const context = createFakeContext([siteRecord()], { activeRuns: [live] })
    const { payload } = await call(context, 'cancel_job', { job_id: RUN_ID })
    expect(payload).toMatchObject({ ok: true, status: 'cancelling' })
    expect(context.cancelled).toEqual([RUN_ID])
  })

  it('caps run/job log lines by byte budget and returns log_path', async () => {
    const context = createFakeContext()
    context.readRunLog = () => ({
      run: PERSISTED_RUN,
      lines: [
        { at: 1, level: 'info', text: 'line-0-'.padEnd(800, 'a') },
        { at: 2, level: 'error', text: 'recent-error' },
        { at: 3, level: 'info', text: 'tail' }
      ],
      truncatedEarlier: 0,
      firstErrorIndex: 1
    })
    const runRes = await call(context, 'get_run_log', { run_id: RUN_ID, max_bytes: 1_000 })
    expect(runRes.payload).toMatchObject({
      ok: true,
      log_path: PERSISTED_RUN.logPath,
      truncated_by_bytes: false,
      truncated_earlier: 0,
      first_error_index: 1
    })

    context.readRunLog = () => ({
      run: PERSISTED_RUN,
      lines: Array.from({ length: 12 }, (_, index) => ({
        at: index,
        level: index === 10 ? 'error' : 'info',
        text: `entry-${index}-${'z'.repeat(300)}`
      })),
      truncatedEarlier: 0,
      firstErrorIndex: 10
    })
    const jobRes = await call(context, 'get_job_status', { job_id: RUN_ID, max_bytes: 1_000 })
    expect(jobRes.payload.truncated_by_bytes).toBe(true)
    expect(Number(jobRes.payload.truncated_earlier)).toBeGreaterThan(0)
    expect(jobRes.payload.log_path).toBe(PERSISTED_RUN.logPath)

    const zeroLog = await call(context, 'get_job_status', { job_id: RUN_ID, max_log_lines: 0 })
    expect(zeroLog.payload.log).toEqual([])
  })

  it('allows run_ssh_command up to 32k chars and supports tail=false', async () => {
    const longCmd = `echo ${'x'.repeat(5_000)}`
    const { isError, payload } = await call(createFakeContext(), 'run_ssh_command', {
      command: longCmd,
      tail: false
    })
    expect(isError).toBe(false)
    expect(String(payload.command).length).toBe(longCmd.length)

    const tooLong = await call(createFakeContext(), 'run_ssh_command', {
      command: 'y'.repeat(33_000)
    })
    expect(tooLong.isError).toBe(true)
    expect(String(tooLong.payload.error)).toContain('32768')
  })
})

describe('password guard', () => {
  it('no tool accepts an argument that looks like a password', () => {
    for (const tool of SITE_MCP_TOOLS) {
      for (const key of Object.keys(tool.inputSchema.properties ?? {})) {
        expect(key, tool.name).not.toMatch(/pass(word|wd)?$|^secret(_value)?$/i)
      }
    }
  })
})
