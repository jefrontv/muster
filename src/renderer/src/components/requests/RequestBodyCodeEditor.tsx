// Editable Monaco for a JSON or raw request body, styled like the response view.
import type React from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import { monaco } from '@/lib/monaco-setup'
import { computeEditorFontSize, resolveEditorFontFamily } from '@/lib/editor-font-zoom'
import { resolveDocumentTheme } from '@/lib/document-theme'
import { useEditorThemeName } from '@/lib/use-editor-theme-name'
import { useAppStore } from '@/store'
import type { ResponseLanguage } from './request-response-view'

type Props = {
  value: string
  language: ResponseLanguage
  onChange: (value: string) => void
  ariaLabel: string
}

export function RequestBodyCodeEditor({
  value,
  language,
  onChange,
  ariaLabel
}: Props): React.JSX.Element {
  const settings = useAppStore((s) => s.settings)
  const editorFontZoomLevel = useAppStore((s) => s.editorFontZoomLevel)
  const fontSize = computeEditorFontSize(settings?.terminalFontSize ?? 13, editorFontZoomLevel)
  const editorThemeName = useEditorThemeName(resolveDocumentTheme(settings?.theme ?? 'system'))
  const handleMount: OnMount = () => {
    monaco.editor.setTheme(editorThemeName)
  }

  return (
    <div className="min-h-32 flex-1 overflow-hidden rounded-md border border-border">
      <Editor
        height="100%"
        language={language}
        theme={editorThemeName}
        value={value}
        onChange={(next) => onChange(next ?? '')}
        onMount={handleMount}
        options={{
          ariaLabel,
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
          tabSize: 2,
          wordWrap: 'on'
        }}
      />
    </div>
  )
}
