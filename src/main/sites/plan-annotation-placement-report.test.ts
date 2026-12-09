import { describe, expect, it } from 'vitest'
import { parsePlanAnnotationPlacementReport } from './plan-annotation-placement-report'

const placed = { requestId: 'r1', onScreen: true, placement: 'tab', lane: 'project:a', ahead: 0 }
const held = {
  requestId: 'r2',
  onScreen: false,
  placement: 'held',
  lane: 'project:a',
  ahead: 1,
  heldBehind: 'r1'
}

describe('parsePlanAnnotationPlacementReport', () => {
  it('accepts every placed kind', () => {
    for (const placement of ['dialog', 'tab', 'page']) {
      expect(parsePlanAnnotationPlacementReport({ ...placed, placement })).toEqual({
        ...placed,
        placement
      })
    }
  })

  it('accepts a held report with the front it waits behind', () => {
    expect(parsePlanAnnotationPlacementReport(held)).toEqual(held)
  })

  it('drops heldBehind from a placed report', () => {
    expect(parsePlanAnnotationPlacementReport({ ...placed, heldBehind: 'r0' })).toEqual(placed)
  })

  it('accepts an empty lane from a window that does not assign lanes', () => {
    expect(parsePlanAnnotationPlacementReport({ ...placed, lane: '' })).toEqual({
      ...placed,
      lane: ''
    })
  })

  it('rejects input that is not an object', () => {
    for (const value of [null, undefined, 'r1', 3, true]) {
      expect(parsePlanAnnotationPlacementReport(value)).toBeNull()
    }
  })

  it('rejects a malformed field', () => {
    const broken = [
      { ...placed, requestId: '' },
      { ...placed, requestId: 7 },
      { ...placed, requestId: 'x'.repeat(513) },
      { ...placed, onScreen: 'yes' },
      { ...placed, placement: 'floating' },
      { ...placed, placement: undefined },
      { ...placed, lane: null },
      { ...placed, lane: 'x'.repeat(513) },
      { ...placed, ahead: -1 },
      { ...placed, ahead: 1.5 },
      { ...placed, ahead: Number.NaN },
      { ...placed, ahead: '0' }
    ]
    for (const report of broken) {
      expect(parsePlanAnnotationPlacementReport(report)).toBeNull()
    }
  })

  it('rejects a held report that names no front, or itself', () => {
    expect(parsePlanAnnotationPlacementReport({ ...held, heldBehind: undefined })).toBeNull()
    expect(parsePlanAnnotationPlacementReport({ ...held, heldBehind: '' })).toBeNull()
    expect(parsePlanAnnotationPlacementReport({ ...held, heldBehind: 'r2' })).toBeNull()
  })
})
