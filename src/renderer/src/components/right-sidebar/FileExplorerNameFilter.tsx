import React from 'react'
import { ListFilter, Loader2, Regex, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SEARCH_FIELD_INPUT, SEARCH_FIELD_SHELL } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { translate } from '@/i18n/i18n'
import { compileFileExplorerNameFilterRegex } from './file-explorer-name-filter-projection'
import { ToggleButton } from './SearchResultItems'

type FileExplorerNameFilterProps = {
  query: string
  useRegex: boolean
  loading?: boolean
  onQueryChange: (value: string) => void
  onToggleRegex: () => void
  onClear: () => void
}

export function FileExplorerNameFilter({
  query,
  useRegex,
  loading = false,
  onQueryChange,
  onToggleRegex,
  onClear
}: FileExplorerNameFilterProps): React.JSX.Element {
  const invalidRegex = useRegex && compileFileExplorerNameFilterRegex(query) === null
  return (
    <div className={cn(SEARCH_FIELD_SHELL, 'gap-1 pr-1')} data-ignore-file-explorer-keys="true">
      <ListFilter className="size-3.5 shrink-0 text-muted-foreground" />
      <input
        type="text"
        className={cn(SEARCH_FIELD_INPUT, invalidRegex && 'text-destructive')}
        aria-label={translate(
          'auto.components.right.sidebar.FileExplorerNameFilter.26fb73c6e3',
          'Find files'
        )}
        aria-invalid={invalidRegex || undefined}
        placeholder={translate(
          'auto.components.right.sidebar.FileExplorerNameFilter.26fb73c6e3',
          'Find files'
        )}
        value={query}
        onChange={(event) => onQueryChange(event.currentTarget.value)}
        spellCheck={false}
      />
      {loading ? <Loader2 className="size-3 shrink-0 animate-spin text-muted-foreground" /> : null}
      {query ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="hit-area size-5 text-muted-foreground hover:text-foreground"
          aria-label={translate(
            'auto.components.right.sidebar.FileExplorerNameFilter.4d5a6b2a49',
            'Clear file filter'
          )}
          onClick={onClear}
        >
          <X className="size-3" />
        </Button>
      ) : null}
      <ToggleButton
        active={useRegex}
        onClick={onToggleRegex}
        title={translate(
          'auto.components.right.sidebar.SearchHeader.6234a5ef85',
          'Use regular expression'
        )}
      >
        <Regex className="size-3.5" />
      </ToggleButton>
    </div>
  )
}
