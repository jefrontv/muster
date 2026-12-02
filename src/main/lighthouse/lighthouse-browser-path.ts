// Picks the Chromium browser Lighthouse drives: CHROME_PATH, then chrome-launcher's finds, then Edge, Brave or Chromium.
import { join } from 'node:path'

type BrowserSearch = {
  platform: NodeJS.Platform
  env: Record<string, string | undefined>
  /** chrome-launcher's Chrome and Chromium installs, best first. */
  launcherInstalls: readonly string[]
  exists: (path: string) => boolean
}

// Edge ships with Windows, so most Windows users can run Lighthouse without installing Chrome.
function otherChromiumPaths(platform: NodeJS.Platform, env: BrowserSearch['env']): string[] {
  if (platform === 'darwin') {
    return [
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    ]
  }
  if (platform === 'win32') {
    const roots = [env['PROGRAMFILES(X86)'], env.PROGRAMFILES, env.LOCALAPPDATA].filter(
      (root): root is string => Boolean(root)
    )
    return roots.flatMap((root) => [
      join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(root, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')
    ])
  }
  return [
    '/usr/bin/microsoft-edge',
    '/usr/bin/microsoft-edge-stable',
    '/usr/bin/brave-browser',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium'
  ]
}

export function findLighthouseBrowser(search: BrowserSearch): string | null {
  const candidates = [
    search.env.CHROME_PATH,
    ...search.launcherInstalls,
    ...otherChromiumPaths(search.platform, search.env)
  ]
  for (const candidate of candidates) {
    if (candidate && search.exists(candidate)) {
      return candidate
    }
  }
  return null
}

export const LIGHTHOUSE_NO_BROWSER_MESSAGE =
  'Lighthouse needs Google Chrome, Microsoft Edge or another Chromium browser. Install Chrome from https://www.google.com/chrome/ and run the test again.'
