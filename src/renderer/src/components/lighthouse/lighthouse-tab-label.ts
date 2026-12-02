// The tab title for a Lighthouse run: its name when it has one, else the site.
import { translate } from '@/i18n/i18n'
import { lighthouseRunHost } from './lighthouse-runs'

export function lighthouseTabLabel(run: { name?: string; url: string }): string {
  return (
    run.name?.trim() ||
    translate('auto.components.lighthouse.LighthouseTab.tabLabel', 'Lighthouse: {{host}}', {
      host: lighthouseRunHost(run.url)
    })
  )
}
