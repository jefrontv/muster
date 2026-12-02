import { describe, expect, it } from 'vitest'
import {
  displayBodyLimit,
  previewImageType,
  REQUEST_DISPLAY_BODY_BYTES,
  REQUEST_DISPLAY_IMAGE_BYTES,
  responseBody
} from './request-response-body'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47])

describe('image responses', () => {
  it('previews whole images and gives them the larger cap', () => {
    expect(previewImageType('image/JPEG; charset=binary')).toBe('image/jpeg')
    expect(previewImageType('image/tiff')).toBeNull()
    expect(displayBodyLimit('image/png')).toBe(REQUEST_DISPLAY_IMAGE_BYTES)
    expect(displayBodyLimit('application/json')).toBe(REQUEST_DISPLAY_BODY_BYTES)
    expect(responseBody(PNG, 'image/png', false)).toEqual({
      text: '',
      truncated: false,
      image: { mimeType: 'image/png', base64: 'iVBORw==' }
    })
  })

  it('skips cut-off images and keeps SVG source as text', () => {
    expect(responseBody(PNG, 'image/png', true).image).toBeUndefined()
    const svg = new TextEncoder().encode('<svg/>')
    expect(responseBody(svg, 'image/svg+xml', false)).toMatchObject({
      text: '<svg/>',
      image: { mimeType: 'image/svg+xml' }
    })
  })
})
