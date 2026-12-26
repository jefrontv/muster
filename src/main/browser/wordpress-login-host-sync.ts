// Rewrites the autofill's allowed hosts at launch and shortly after a site is added or edited.

import type { Store } from '../persistence'
import {
  registerWordPressLoginSettingsBridge,
  syncInstalledWordPressLogin
} from './bundled-extension-service'
import { wordPressLoginHosts } from './wordpress-login-hosts'

/** A setup or import saves a site many times in a row; one rewrite covers them. */
const SETTLE_MS = 1_000

let stop: (() => void) | null = null

export function registerWordPressLoginSettings(store: Store): void {
  registerWordPressLoginSettingsBridge({
    getUsername: () => store.getSettings().wordPressAutofillUsername ?? '',
    getAutoLogin: () => store.getSettings().wordPressAutofillAutoLogin === true,
    getHosts: () => wordPressLoginHosts(store.listSites()),
    setConfig: ({ username, autoLogin }) => {
      store.updateSettings({
        wordPressAutofillUsername: username,
        wordPressAutofillAutoLogin: autoLogin
      })
    }
  })
  keepWordPressLoginHostsCurrent(store)
}

export function keepWordPressLoginHostsCurrent(store: Pick<Store, 'onSitesChanged'>): void {
  stop?.()
  let timer: ReturnType<typeof setTimeout> | null = null
  const sync = (): void => {
    timer = null
    void syncInstalledWordPressLogin().catch((error: unknown) => {
      console.warn('[browser-extensions] could not refresh WordPress autofill', error)
    })
  }
  const unsubscribe = store.onSitesChanged(() => {
    clearTimeout(timer ?? undefined)
    timer = setTimeout(sync, SETTLE_MS)
    timer.unref?.()
  })
  stop = () => {
    clearTimeout(timer ?? undefined)
    unsubscribe()
  }
  sync()
}
