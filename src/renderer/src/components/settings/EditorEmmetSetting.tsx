import type React from 'react'
import type { GlobalSettings } from '../../../../shared/types'
import { translate } from '@/i18n/i18n'
import { SearchableSetting } from './SearchableSetting'
import { SettingsSwitchRow } from './SettingsFormControls'

type EditorEmmetSettingProps = {
  settings: Pick<GlobalSettings, 'editorEmmetEnabled'>
  updateSettings: (updates: Partial<GlobalSettings>) => void
}

export function EditorEmmetSetting({
  settings,
  updateSettings
}: EditorEmmetSettingProps): React.JSX.Element {
  const enabled = settings.editorEmmetEnabled ?? true
  const title = translate(
    'auto.components.settings.GeneralEditorSettingsSection.emmetTitle',
    'Emmet'
  )
  const description = translate(
    'auto.components.settings.GeneralEditorSettingsSection.emmetDescription',
    'Expand abbreviations like ul>li*3 in HTML, PHP, CSS and JSX files.'
  )

  return (
    <SearchableSetting
      title={title}
      description={description}
      keywords={['emmet', 'abbreviation', 'html', 'css', 'jsx', 'expand', 'snippet']}
    >
      <SettingsSwitchRow
        label={title}
        description={description}
        checked={enabled}
        onChange={() => updateSettings({ editorEmmetEnabled: !enabled })}
      />
    </SearchableSetting>
  )
}
