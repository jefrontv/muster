// A titled block of the Lighthouse overview.
import type React from 'react'
import { SECTION_LABEL } from '@/components/ui/section-label-classes'
import { cn } from '@/lib/utils'

export function LighthouseSection({
  title,
  action,
  className,
  children
}: {
  title: string
  action?: React.ReactNode
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex min-h-6 items-center gap-2 border-b border-border pb-1.5">
        <h2 className={SECTION_LABEL}>{title}</h2>
        {action ? <div className="ml-auto flex items-center gap-1">{action}</div> : null}
      </div>
      {children}
    </section>
  )
}
