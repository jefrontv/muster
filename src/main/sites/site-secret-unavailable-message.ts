// Banner text for a refused site-secret save; each OS needs a different fix.
export function siteSecretUnavailableMessage(platform: NodeJS.Platform): string {
  if (platform === 'darwin') {
    return (
      "macOS didn't let Muster use its keychain key, so site passwords can't be saved. " +
      'Restart Muster and choose Always Allow when macOS asks about Safe Storage.'
    )
  }
  if (platform === 'linux') {
    return (
      "No system keyring is available, so site passwords can't be saved. " +
      'Start gnome-keyring or KWallet and restart Muster, or launch it with --password-store=gnome-libsecret.'
    )
  }
  return "OS encryption is unavailable, so site passwords can't be saved. Restart Muster and try again."
}
