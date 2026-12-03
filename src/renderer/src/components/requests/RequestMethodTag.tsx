// The request method in its colour, used wherever a request is listed.
import type React from 'react'
import { cn } from '@/lib/utils'
import type { HttpMethod } from '../../../../shared/requests-types'

export const METHOD_TEXT_CLASS: Record<HttpMethod, string> = {
  GET: 'text-status-success',
  POST: 'text-status-info',
  PUT: 'text-status-attention',
  PATCH: 'text-status-attention',
  DELETE: 'text-status-danger',
  HEAD: 'text-muted-foreground',
  OPTIONS: 'text-muted-foreground'
}

export function methodTextClass(method: string): string {
  return METHOD_TEXT_CLASS[method as HttpMethod] ?? 'text-muted-foreground'
}

export function RequestMethodTag({
  method,
  className
}: {
  method: string
  className?: string
}): React.JSX.Element {
  return (
    <span className={cn('w-11 shrink-0 font-mono text-[11px]', methodTextClass(method), className)}>
      {method}
    </span>
  )
}
