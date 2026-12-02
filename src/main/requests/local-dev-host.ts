// Hosts where self-signed HTTPS is expected (LocalWP, ddev, Lando, Valet, mkcert setups).

const LOCAL_DEV_SUFFIXES = ['.localhost', '.local', '.test', '.ddev.site', '.lndo.site']

export function isLocalDevHost(hostname: string): boolean {
  const host = hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '')
  if (host === 'localhost' || host === '::1' || /^127\.\d+\.\d+\.\d+$/.test(host)) {
    return true
  }
  return LOCAL_DEV_SUFFIXES.some((suffix) => host.endsWith(suffix))
}
