// Markdown to HTML for exported overviews; raw HTML in notes shows as text and only web links survive.
import { Marked, type Tokens } from 'marked'
import { escapeLighthouseHtml } from '../../../../shared/lighthouse-export-html'

const SAFE_HREF = /^(https?:|mailto:|#)/i

const markdown = new Marked({ gfm: true, async: false })
markdown.use({
  renderer: {
    html: (token: Tokens.HTML | Tokens.Tag) => escapeLighthouseHtml(token.text),
    link(token: Tokens.Link) {
      const text = this.parser.parseInline(token.tokens)
      return SAFE_HREF.test(token.href)
        ? `<a href="${escapeLighthouseHtml(token.href)}">${text}</a>`
        : text
    },
    image: (token: Tokens.Image) => escapeLighthouseHtml(token.text)
  }
})

export function renderLighthouseMarkdownHtml(source: string): string {
  return markdown.parse(source) as string
}
