// A plan's images in the shared image viewer: zoom, pan, arrows to page.
import type React from 'react'
import { useCallback, useEffect, useState } from 'react'
import ImageViewerPopup from '@/components/editor/ImageViewerPopup'
import { ImageViewerPager, useImageViewerArrowKeys } from '@/components/editor/image-viewer-pager'
import { useImageViewerZoomSurface } from '@/components/editor/image-viewer-zoom-surface'
import type { ImageViewerImageDimensions } from '@/components/editor/image-viewer-zoom'
import { cn } from '@/lib/utils'

export type PlanReviewImage = { src: string; alt: string }

/* oxlint-disable react-doctor/no-adjust-state-on-prop-change -- Why: zoom and measured size describe the image on screen, so paging must drop them in the same render. */
export function PlanReviewImageLightbox({
  images,
  openIndex,
  onNavigate,
  onClose
}: {
  images: readonly PlanReviewImage[]
  /** null keeps the dialog closed. */
  openIndex: number | null
  onNavigate: (index: number) => void
  onClose: () => void
}): React.JSX.Element {
  const image = openIndex === null ? null : (images[openIndex] ?? null)
  const total = images.length
  const [imageDimensions, setImageDimensions] = useState<ImageViewerImageDimensions | null>(null)
  const surface = useImageViewerZoomSurface({
    imageDimensions,
    active: image !== null,
    measureKey: image?.src ?? null,
    wheelZoomAndDragPan: true
  })

  const src = image?.src ?? null
  const [lastSrc, setLastSrc] = useState(src)
  if (lastSrc !== src) {
    setLastSrc(src)
    surface.setZoom(1)
    setImageDimensions(null)
  }

  const scrollToOrigin = surface.scrollToOrigin
  useEffect(() => {
    scrollToOrigin()
  }, [src, scrollToOrigin])

  useImageViewerArrowKeys(openIndex, total, onNavigate)

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        onClose()
      }
    },
    [onClose]
  )

  return (
    <ImageViewerPopup
      filename={image?.alt || imageName(image?.src)}
      imageLayoutStyle={surface.imageLayoutStyle}
      isOpen={image !== null}
      onOpenChange={handleOpenChange}
      setSurfaceRef={surface.setSurfaceRef}
      zoomPercent={surface.zoomPercent}
      surfacePanProps={surface.panProps}
      headerActions={
        openIndex !== null && total > 1 ? (
          <ImageViewerPager index={openIndex} total={total} onNavigate={onNavigate} />
        ) : null
      }
    >
      {image ? (
        <img
          src={image.src}
          alt={image.alt}
          className={cn(
            'object-contain',
            surface.imageLayoutSize !== null ? 'block h-full w-full' : 'block max-h-full max-w-full'
          )}
          onLoad={(event) => {
            const loaded = event.currentTarget
            setImageDimensions({ width: loaded.naturalWidth, height: loaded.naturalHeight })
          }}
        />
      ) : null}
    </ImageViewerPopup>
  )
}

function imageName(src: string | undefined): string {
  if (!src || src.startsWith('blob:') || src.startsWith('data:')) {
    return ''
  }
  return decodeURIComponent(src.split(/[?#]/)[0].split('/').pop() ?? '')
}
