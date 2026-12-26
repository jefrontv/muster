import { describe, expect, it } from 'vitest'
import { createEmptySiteEnvironment, type SiteEnvironment } from '../../shared/site-types'
import { wordPressLoginHosts } from './wordpress-login-hosts'

const environment = (patch: Partial<SiteEnvironment>): SiteEnvironment => ({
  ...createEmptySiteEnvironment(),
  ...patch
})

describe('wordPressLoginHosts', () => {
  it('covers the local domain and every environment, with and without www', () => {
    expect(
      wordPressLoginHosts([
        {
          localDomain: 'acme.local',
          environments: {
            main: environment({ liveDomain: 'www.acme.com' }),
            staging: environment({
              liveDomain: 'staging.acme.com/shop',
              liveDomainProtocol: 'http'
            })
          }
        }
      ])
    ).toEqual([
      'acme.local',
      'https://acme.com',
      'https://www.acme.com',
      'staging.acme.com',
      'www.acme.local',
      'www.staging.acme.com'
    ])
  })

  it('lets a scheme typed into the domain win, and keeps a port', () => {
    const hosts = wordPressLoginHosts([
      {
        localDomain: 'localhost:10003',
        environments: { main: environment({ liveDomain: 'http://old.acme.com' }) }
      }
    ])
    expect(hosts).toContain('localhost:10003')
    expect(hosts).toContain('old.acme.com')
  })

  it('ignores blank and unusable domains', () => {
    expect(
      wordPressLoginHosts([
        { localDomain: ' ', environments: { main: environment({ liveDomain: 'not a host' }) } }
      ])
    ).toEqual([])
  })
})
