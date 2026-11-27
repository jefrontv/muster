// Writes config/telemetry-allowlist.json from the zod event schemas, then formats it like the rest of the repo.
import { spawnSync } from 'node:child_process'

function run(args) {
  const result = spawnSync('pnpm', args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, MUSTER_EXPORT_TELEMETRY_ALLOWLIST: '1' }
  })
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

run([
  'exec',
  'vitest',
  'run',
  '--config',
  'config/vitest.config.ts',
  'src/shared/telemetry-allowlist.test.ts'
])
run(['exec', 'oxfmt', '--write', 'config/telemetry-allowlist.json'])
