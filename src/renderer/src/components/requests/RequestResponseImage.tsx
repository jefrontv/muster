// Previews an image response from the bytes main sent; SVG can switch to its source.
import type React from 'react'
import { useState } from 'react'
import { translate } from '@/i18n/i18n'
import { Button } from '@/components/ui/button'
import { RequestResponseBody } from './RequestResponseBody'

type Props = {
  image: { mimeType: string; base64: string }
  /** The decoded text, set only for text formats such as SVG. */
  source: string
}

export function RequestResponseImage({ image, source }: Props): React.JSX.Element {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const [showSource, setShowSource] = useState(false)
  return (
    <div className="flex h-full flex-col gap-2">
      {showSource ? (
        <div className="min-h-0 flex-1 overflow-hidden rounded-md">
          <RequestResponseBody text={source} language="xml" />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-md border border-border bg-foreground/[0.03] p-4 scrollbar-sleek">
          <img
            src={`data:${image.mimeType};base64,${image.base64}`}
            alt={translate('auto.components.requests.RequestResponseImage.alt', 'Response image')}
            onLoad={(event) =>
              setSize({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight
              })
            }
            className="max-h-full max-w-full object-contain"
          />
        </div>
      )}
      <div className="flex h-6 items-center gap-3 text-xs tabular-nums text-muted-foreground">
        <span className="font-mono">{image.mimeType}</span>
        {size ? (
          <span>
            {size.width} × {size.height}
          </span>
        ) : null}
        {source ? (
          <Button
            size="xs"
            variant="ghost"
            className="ml-auto"
            onClick={() => setShowSource((current) => !current)}
          >
            {showSource
              ? translate('auto.components.requests.RequestResponseImage.viewImage', 'View image')
              : translate(
                  'auto.components.requests.RequestResponseImage.viewSource',
                  'View source'
                )}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
