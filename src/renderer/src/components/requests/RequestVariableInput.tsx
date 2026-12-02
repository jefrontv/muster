// One-line field that highlights {{variables}} and completes them from the active environment.
import type React from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { substituteRequestVariables } from '../../../../shared/request-variables'
import {
  insertVariable,
  matchVariables,
  splitVariableTokens,
  variableQueryAt
} from './request-variable-tokens'
import { useRequestVariables } from './request-variables-context'

export const VARIABLE_SET_CLASS =
  'rounded-[3px] bg-status-info-background text-status-info shadow-[inset_0_0_0_1px_var(--status-info-border)]'
export const VARIABLE_MISSING_CLASS =
  'rounded-[3px] bg-status-danger-background text-status-danger shadow-[inset_0_0_0_1px_var(--status-danger-border)]'

type Props = {
  value: string
  onChange: (value: string) => void
  ariaLabel: string
  placeholder?: string
  /** The box: size, fill, rounding, focus ring. */
  className?: string
  /** Text metrics shared by the field and its highlight layer, so they line up. */
  textClassName?: string
  /** Look of the shown text only, e.g. struck through when a row is off. */
  displayClassName?: string
  onEnter?: () => void
}

export function RequestVariableInput({
  value,
  onChange,
  ariaLabel,
  placeholder,
  className,
  textClassName,
  displayClassName,
  onEnter
}: Props): React.JSX.Element {
  const variables = useRequestVariables()
  const inputRef = useRef<HTMLInputElement>(null)
  const layerRef = useRef<HTMLDivElement>(null)
  const pendingCaret = useRef<number | null>(null)
  const [caret, setCaret] = useState<number | null>(null)
  const [active, setActive] = useState(0)
  const [dismissedAt, setDismissedAt] = useState<number | null>(null)

  const query = variables && caret !== null ? variableQueryAt(value, caret) : null
  const options = query && variables ? matchVariables(variables, query.query) : []
  const open = query !== null && options.length > 0 && dismissedAt !== query.start
  const activeIndex = Math.min(active, Math.max(options.length - 1, 0))

  const syncScroll = (): void => {
    if (layerRef.current && inputRef.current) {
      layerRef.current.scrollLeft = inputRef.current.scrollLeft
    }
  }
  const trackCaret = (): void => {
    setCaret(inputRef.current?.selectionStart ?? null)
    syncScroll()
  }

  useLayoutEffect(() => {
    const input = inputRef.current
    if (pendingCaret.current !== null && input) {
      input.setSelectionRange(pendingCaret.current, pendingCaret.current)
      setCaret(pendingCaret.current)
      pendingCaret.current = null
    }
    syncScroll()
  }, [value])

  const choose = (name: string): void => {
    if (!query || caret === null) {
      return
    }
    const next = insertVariable(value, query, caret, name)
    pendingCaret.current = next.caret
    setActive(0)
    onChange(next.text)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const step = event.key === 'ArrowDown' ? 1 : -1
        setActive((activeIndex + step + options.length) % options.length)
        return
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        choose(options[activeIndex])
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setDismissedAt(query.start)
        return
      }
    }
    if (event.key === 'Enter' && !event.nativeEvent.isComposing && onEnter) {
      event.preventDefault()
      onEnter()
    }
  }

  const segments = variables ? splitVariableTokens(value) : null
  const resolved =
    variables && segments?.some((segment) => segment.name)
      ? substituteRequestVariables(value, variables)
      : undefined

  return (
    <Popover open={open}>
      <PopoverAnchor asChild>
        <div className={cn('relative min-w-0', className)} title={resolved}>
          <div
            ref={layerRef}
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre text-foreground',
              textClassName,
              displayClassName
            )}
          >
            {segments
              ? segments.map((segment, index) =>
                  segment.name ? (
                    <span
                      key={index}
                      className={
                        variables && Object.prototype.hasOwnProperty.call(variables, segment.name)
                          ? VARIABLE_SET_CLASS
                          : VARIABLE_MISSING_CLASS
                      }
                    >
                      {segment.text}
                    </span>
                  ) : (
                    <span key={index}>{segment.text}</span>
                  )
                )
              : value}
          </div>
          <input
            ref={inputRef}
            value={value}
            placeholder={placeholder}
            aria-label={ariaLabel}
            spellCheck={false}
            onChange={(event) => {
              setDismissedAt(null)
              setCaret(event.target.selectionStart)
              onChange(event.target.value)
            }}
            onSelect={trackCaret}
            onFocus={trackCaret}
            onScroll={syncScroll}
            onBlur={() => setCaret(null)}
            onKeyDown={onKeyDown}
            className={cn(
              'relative h-full w-full min-w-0 bg-transparent text-transparent caret-foreground outline-none selection:bg-foreground/20 placeholder:text-muted-foreground',
              textClassName
            )}
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        sideOffset={4}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        className="flex w-72 flex-col gap-0.5 p-1.5"
      >
        {options.map((name, index) => (
          <button
            key={name}
            type="button"
            onMouseDown={(event) => {
              event.preventDefault()
              choose(name)
            }}
            onMouseEnter={() => setActive(index)}
            className={cn(
              'flex w-full min-w-0 items-center gap-3 rounded-md px-2 py-1.5 text-left',
              index === activeIndex && 'bg-foreground/[0.06]'
            )}
          >
            <span className="shrink-0 font-mono text-xs text-foreground">{name}</span>
            <span className="ml-auto min-w-0 truncate font-mono text-xs text-muted-foreground">
              {variables?.[name]}
            </span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  )
}
