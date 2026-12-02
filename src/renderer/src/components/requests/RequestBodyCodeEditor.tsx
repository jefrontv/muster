// Editable Monaco for a JSON or raw request body, styled like the response view, with {{variable}} help.
import type React from 'react'
import { useCallback, useEffect, useRef } from 'react'
import Editor, { type OnMount } from '@monaco-editor/react'
import { monaco } from '@/lib/monaco-setup'
import { computeEditorFontSize, resolveEditorFontFamily } from '@/lib/editor-font-zoom'
import { resolveDocumentTheme } from '@/lib/document-theme'
import { useEditorThemeName } from '@/lib/use-editor-theme-name'
import { useAppStore } from '@/store'
import type { ResponseLanguage } from './request-response-view'
import { useRequestVariables } from './request-variables-context'
import {
  matchVariables,
  splitVariableTokens,
  variableQueryAt,
  variableTailLength
} from './request-variable-tokens'

type CodeEditor = Parameters<OnMount>[0]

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
  const variables = useRequestVariables()
  const variablesRef = useRef(variables)
  variablesRef.current = variables
  const editorRef = useRef<CodeEditor | null>(null)
  const decorationsRef = useRef<ReturnType<CodeEditor['createDecorationsCollection']> | null>(null)

  const refreshDecorations = useCallback((): void => {
    const model = editorRef.current?.getModel()
    const known = variablesRef.current
    if (!model || !decorationsRef.current) {
      return
    }
    const decorations: Parameters<NonNullable<typeof decorationsRef.current>['set']>[0][number][] =
      []
    for (let line = 1; known && line <= model.getLineCount(); line++) {
      let column = 1
      for (const segment of splitVariableTokens(model.getLineContent(line))) {
        const end = column + segment.text.length
        if (segment.name) {
          decorations.push({
            range: new monaco.Range(line, column, line, end),
            options: {
              inlineClassName: Object.prototype.hasOwnProperty.call(known, segment.name)
                ? 'monaco-request-variable'
                : 'monaco-request-variable-missing'
            }
          })
        }
        column = end
      }
    }
    decorationsRef.current.set(decorations)
  }, [])

  useEffect(refreshDecorations, [variables, value, refreshDecorations])

  useEffect(() => {
    // Why: providers are per language; the model check keeps this one to this editor.
    const provider = monaco.languages.registerCompletionItemProvider(language, {
      triggerCharacters: ['{'],
      provideCompletionItems: (model, position) => {
        const known = variablesRef.current
        if (!known || model !== editorRef.current?.getModel()) {
          return { suggestions: [] }
        }
        const line = model.getLineContent(position.lineNumber)
        const query = variableQueryAt(line, position.column - 1)
        if (!query) {
          return { suggestions: [] }
        }
        const range = new monaco.Range(
          position.lineNumber,
          query.start + 1,
          position.lineNumber,
          position.column + variableTailLength(line.slice(position.column - 1))
        )
        return {
          suggestions: matchVariables(known, query.query).map((name, index) => ({
            label: name,
            kind: monaco.languages.CompletionItemKind.Variable,
            detail: known[name],
            insertText: `{{${name}}}`,
            filterText: `{{${name}`,
            sortText: String(index).padStart(4, '0'),
            range
          }))
        }
      }
    })
    return () => provider.dispose()
  }, [language])

  const handleMount: OnMount = (editor) => {
    editorRef.current = editor
    decorationsRef.current = editor.createDecorationsCollection()
    monaco.editor.setTheme(editorThemeName)
    refreshDecorations()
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
          quickSuggestions: { other: true, strings: true, comments: false },
          renderLineHighlight: 'none',
          scrollBeyondLastLine: false,
          tabSize: 2,
          wordWrap: 'on'
        }}
      />
    </div>
  )
}
