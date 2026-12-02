import { describe, expect, it } from 'vitest'
import { dropBlankLineBeforeLists } from './activecollab-list-lead-in'

describe('dropBlankLineBeforeLists', () => {
  it('drops blank paragraphs between a lead-in and its list', () => {
    expect(
      dropBlankLineBeforeLists(
        '<p>Sorted:</p><p>&nbsp;</p><ul><li>a</li></ul><p>&nbsp;</p><p>Next</p>'
      )
    ).toBe('<p>Sorted:</p><ul><li>a</li></ul><p>&nbsp;</p><p>Next</p>')
  })

  it('handles ordered lists, <br> blanks, attributes and stacked blanks', () => {
    expect(
      dropBlankLineBeforeLists(
        '<p>Steps:</p><p style="x"><br></p>\n<p> </p><ol start="2"><li>a</li></ol>'
      )
    ).toBe('<p>Steps:</p><ol start="2"><li>a</li></ol>')
  })

  it('leaves blank lines that are not before a list', () => {
    const html = '<p>Hi</p><p>&nbsp;</p><p>There</p><ul><li>a</li></ul>'
    expect(dropBlankLineBeforeLists(html)).toBe(html)
  })
})
