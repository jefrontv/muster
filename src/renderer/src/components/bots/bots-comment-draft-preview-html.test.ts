// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { draftPreviewHtml } from './bots-comment-draft-preview-html'

describe('draftPreviewHtml', () => {
  it('keeps lists, emphasis and mentions, drops spacer paragraphs and link targets', () => {
    const html = draftPreviewHtml(
      '<p>Hey <span class="new_mention" data-user-id="7" data-type="user">Paul</span></p><p>&nbsp;</p>' +
        '<ul><li><strong>Menus</strong> fixed</li><li>See <a href="https://x.test">page</a></li></ul>' +
        '<img src="x" onerror="alert(1)"><script>alert(1)</script>'
    )
    expect(html).toBe(
      '<p>Hey <span class="activecollab-comment-mention" data-user-id="7">@Paul</span></p>' +
        '<ul><li><strong>Menus</strong> fixed</li><li>See <a>page</a></li></ul>'
    )
  })
})
