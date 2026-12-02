import { describe, expect, it, vi } from 'vitest'
import { NIM_LANGUAGE_ID, nimLanguageConfiguration, registerNimLanguage } from './register-nim'

function createMonacoMock(languages: { id: string }[] = []) {
  return {
    languages: {
      getLanguages: vi.fn(() => languages),
      register: vi.fn(),
      setLanguageConfiguration: vi.fn()
    }
  }
}

describe('registerNimLanguage', () => {
  it('registers Nim extensions and its language configuration', () => {
    const monaco = createMonacoMock()

    registerNimLanguage(monaco as never)

    expect(monaco.languages.register).toHaveBeenCalledWith({
      id: NIM_LANGUAGE_ID,
      extensions: ['.nim', '.nims', '.nimble'],
      aliases: ['Nim', 'nim']
    })
    expect(monaco.languages.setLanguageConfiguration).toHaveBeenCalledWith(
      NIM_LANGUAGE_ID,
      nimLanguageConfiguration
    )
  })

  it('skips a second registration', () => {
    const monaco = createMonacoMock([{ id: NIM_LANGUAGE_ID }])

    registerNimLanguage(monaco as never)

    expect(monaco.languages.register).not.toHaveBeenCalled()
  })
})
