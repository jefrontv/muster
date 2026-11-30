// Attributes must land before src: Electron reads partition and allowpopups only when the guest starts.
export function createBotsWebview(
  doc: Pick<Document, 'createElement'>,
  partition: string,
  url: string
): Electron.WebviewTag {
  const webview = doc.createElement('webview') as Electron.WebviewTag
  webview.setAttribute('partition', partition)
  // Without it Electron drops _blank links and window.open before the main-process open handler runs (issue #31).
  webview.setAttribute('allowpopups', '')
  webview.setAttribute('src', url)
  webview.className = 'flex size-full border-0'
  return webview
}
