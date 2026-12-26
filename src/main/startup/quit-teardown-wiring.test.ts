import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

describe('quit teardown wiring', () => {
  it('stops the site bridge on will-quit, because before-quit can be cancelled', () => {
    const source = read('src/main/index.ts')
    const beforeQuit = source.indexOf("app.on('before-quit'")
    const willQuit = source.indexOf("app.on('will-quit'")
    expect(beforeQuit).toBeGreaterThan(0)
    expect(willQuit).toBeGreaterThan(beforeQuit)
    expect(source.slice(beforeQuit, willQuit)).not.toContain('siteWriteBridgeServer.stop()')
    expect(source.slice(willQuit)).toContain('siteWriteBridgeServer.stop()')
  })

  it('stops the chat connector on will-quit', () => {
    expect(read('src/main/ipc/chat-connector.ts')).toContain(
      "app.on('will-quit', () => stopChatConnectorServer())"
    )
  })
})
