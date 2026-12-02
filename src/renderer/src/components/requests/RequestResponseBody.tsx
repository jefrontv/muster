// Read-only Monaco view of a response body, set up like the app's other embedded editors.
import type React from 'react'
import { useMemo } from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import { monaco } from '@/lib/monaco-setup'
import { computeEditorFontSize, resolveEditorFontFamily } from '@/lib/editor-font-zoom'
import { resolveDocumentTheme } from '@/lib/document-theme'
import { useEditorThemeName } from '@/lib/use-editor-theme-name'
import { useAppStore } from '@/store'
import { formatResponseBody, type ResponseLanguage } from './request-response-view'

type Props = { text: string; language: ResponseLanguage }

export function RequestResponseBody({ text, language }: Props): React.JSX.Element {
  const settings = useAppStore((s) => s.settings)
  const editorFontZoomLevel = useAppStore((s) => s.editorFontZoomLevel)
  const fontSize = computeEditorFontSize(settings?.terminalFontSize ?? 13, editorFontZoomLevel)
  const editorThemeName = useEditorThemeName(resolveDocumentTheme(settings?.theme ?? 'system'))
  const value = useMemo(() => formatResponseBody(text, language), [text, language])
  const handleMount: OnMount = () => {
    monaco.editor.setTheme(editorThemeName)
  }

  return (
    <Editor
      height="100%"
      language={language}
      theme={editorThemeName}
      value={value}
      onMount={handleMount}
      options={{
        readOnly: true,
        domReadOnly: true,
        automaticLayout: true,
        fontFamily: resolveEditorFontFamily(settings),
        fontSize,
        folding: true,
        glyphMargin: false,
        lineNumbersMinChars: 3,
        minimap: { enabled: false },
        overviewRulerLanes: 0,
        renderLineHighlight: 'none',
        scrollBeyondLastLine: false,
        wordWrap: 'on'
      }}
    />
  )
}
