// Fills the WordPress login form from the credentials Muster wrote into config.js.
//
// config.js is generated per install (see browser-extension-bundles.ts) and runs first in the
// same content_scripts entry, so credentials arrive without chrome.storage — Electron's storage
// support is partial, and Muster (not an extension popup) owns configuration.
;(function () {
  // Any page can call itself wp-login, so only the user's own sites get the password.
  function isKnownSite(hosts) {
    return (
      Array.isArray(hosts) &&
      hosts.some(function (entry) {
        if (entry.startsWith('https://')) {
          return window.location.origin === entry
        }
        return entry === window.location.host || entry === window.location.hostname
      })
    )
  }

  // getAttribute, because a field named "action" would shadow form.action.
  function staysOnThisSite(form) {
    try {
      const target = new URL(form.getAttribute('action') || '', window.location.href)
      return (
        target.host === window.location.host &&
        (target.protocol === window.location.protocol || target.protocol === 'https:')
      )
    } catch {
      return false
    }
  }

  const config = globalThis.__MUSTER_WP_LOGIN__
  if (!config || !config.username || !config.password || !isKnownSite(config.hosts)) {
    return
  }

  const params = new URLSearchParams(window.location.search)
  // A deliberate logout or a re-auth prompt must not be undone by autofill.
  if (params.get('loggedout') === 'true' || params.get('reauth') === '1') {
    return
  }

  const form = document.getElementById('loginform')
  // #login_error means the last attempt failed; refilling and resubmitting would loop.
  if (!form || document.getElementById('login_error')) {
    return
  }

  if (!staysOnThisSite(form)) {
    return
  }

  const usernameField = form.querySelector('#user_login')
  const passwordField = form.querySelector('#user_pass')
  if (!usernameField || !passwordField) {
    return
  }

  // Only fill an untouched form so a user mid-edit is never overwritten.
  if (usernameField.value || passwordField.value) {
    return
  }

  usernameField.value = config.username
  passwordField.value = config.password

  if (config.autoLogin === true) {
    form.submit()
  }
})()
