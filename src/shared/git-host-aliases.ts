// SSH-only aliases that git remotes use in place of a host's web domain.
// Why: Bitbucket moved SSH to ssh.bitbucket.org (bitbucket.org stopped serving SSH on 12 Nov 2026).

const WEB_HOST_BY_GIT_HOST: Record<string, string> = {
  'ssh.github.com': 'github.com',
  'www.bitbucket.org': 'bitbucket.org',
  'ssh.bitbucket.org': 'bitbucket.org',
  'altssh.bitbucket.org': 'bitbucket.org'
}

/** The browsable host for a remote's hostname, e.g. ssh.bitbucket.org -> bitbucket.org. */
export function webHostForGitHost(hostname: string): string {
  const normalized = hostname.trim().toLowerCase()
  return WEB_HOST_BY_GIT_HOST[normalized] ?? normalized
}

export function isBitbucketHostname(hostname: string): boolean {
  return webHostForGitHost(hostname) === 'bitbucket.org'
}
