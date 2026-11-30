import type React from 'react'
import { useEffect } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'

/** Left/right arrows page an open image viewer, wrapping at both ends. */
export function useImageViewerArrowKeys(
  openIndex: number | null,
  total: number,
  onNavigate: (index: number) => void
): void {
  useEffect(() => {
    if (openIndex === null || total < 2) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
      if (step === 0) {
        return
      }
      event.preventDefault()
      onNavigate((openIndex + step + total) % total)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onNavigate, openIndex, total])
}

export function ImageViewerPager({
  index,
  total,
  onNavigate
}: {
  index: number
  total: number
  onNavigate: (index: number) => void
}): React.JSX.Element {
  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={() => onNavigate((index - 1 + total) % total)}
        aria-label={translate(
          'auto.components.activecollab.attachments.previous_image',
          'Previous image'
        )}
      >
        <ChevronLeft />
      </Button>
      <span className="tabular-nums text-xs text-muted-foreground">
        {translate(
          'auto.components.activecollab.attachments.image_position',
          '{{value0}} of {{value1}}',
          { value0: index + 1, value1: total }
        )}
      </span>
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={() => onNavigate((index + 1) % total)}
        aria-label={translate('auto.components.activecollab.attachments.next_image', 'Next image')}
      >
        <ChevronRight />
      </Button>
    </>
  )
}
