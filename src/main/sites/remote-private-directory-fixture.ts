// Test answer for the command that creates the private folder on the server.

import type { SiteExecResult } from './pipeline-contract'

export const FAKE_PRIVATE_DIRECTORY = './.muster-tmp.test'

/** Null for every other command, so a fake session can put this in front of its own answers. */
export function answerPrivateDirectory(command: string): SiteExecResult | null {
  return command.includes('mktemp -d')
    ? { code: 0, stdout: `${FAKE_PRIVATE_DIRECTORY}\n`, stderr: '' }
    : null
}
