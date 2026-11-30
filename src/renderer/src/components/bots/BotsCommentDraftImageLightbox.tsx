// A draft's images in the shared image viewer: pinch/ctrl-wheel zoom, drag to pan, arrows to page.
import type React from 'react'
import { useCallback, useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import ImageViewerPopup from '@/components/editor/ImageViewerPopup'
import { ImageViewerPager, useImageViewerArrowKeys } from '@/components/editor/image-viewer-pager'
import { useImageViewerZoomSurface } from '@/components/editor/image-viewer-zoom-surface'
import type { ImageViewerImageDimensions } from '@/components/editor/image-viewer-zoom'
import { cn } from '@/lib/utils'
import type { BotsCommentDraftAttachment } from '../../../../shared/bots-comment-draft-types'
import { usePreview } from './bots-comment-draft-previews'

/* oxlint-disable react-doctor/no-adjust-state-on-prop-change -- Why: zoom and measured size describe the image on screen, so paging must drop them in the same render. */
export function BotsCommentDraftImageLightbox({
  draftId,
  images,
  openIndex,
  onNavigate,
  onClose
}: {
  draftId: string
  images: BotsCommentDraftAttachment[]
  /** null keeps the dialog closed; the index addresses `images`. */
  openIndex: number | null
  onNavigate: (index: number) => void
  onClose: () => void
}): React.JSX.Element {
  const file = openIndex === null ? null : (images[openIndex] ?? null)
  const url = usePreview(draftId, file)
  const total = images.length

  const [imageDimensions, setImageDimensions] = useState<ImageViewerImageDimensions | null>(null)
  const surface = useImageViewerZoomSurface({
    imageDimensions,
    active: file !== null,
    measureKey: file?.id ?? null,
    wheelZoomAndDragPan: true
  })

  const fileId = file?.id ?? null
  const [lastFileId, setLastFileId] = useState(fileId)
  if (lastFileId !== fileId) {
    setLastFileId(fileId)
    surface.setZoom(1)
    setImageDimensions(null)
  }

  const scrollToOrigin = surface.scrollToOrigin
  useEffect(() => {
    scrollToOrigin()
  }, [fileId, scrollToOrigin])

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
      filename={file?.name ?? ''}
      imageLayoutStyle={url ? surface.imageLayoutStyle : undefined}
      isOpen={file !== null}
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
      {file && url ? (
        <img
          src={url}
          alt={file.name}
          className={cn(
            'object-contain',
            surface.imageLayoutSize !== null ? 'block h-full w-full' : 'block max-h-full max-w-full'
          )}
          onLoad={(event) => {
            const image = event.currentTarget
            setImageDimensions({ width: image.naturalWidth, height: image.naturalHeight })
          }}
        />
      ) : file ? (
        <LoaderCircle className="size-4 animate-spin text-muted-foreground" />
      ) : null}
    </ImageViewerPopup>
  )
}
