import { describe, expect, it } from 'vitest'
import { renderLighthouseMarkdownHtml } from './lighthouse-markdown-html'

describe('renderLighthouseMarkdownHtml', () => {
  it('renders Markdown', () => {
    expect(renderLighthouseMarkdownHtml('Fix the **hero image**.')).toContain(
      '<strong>hero image</strong>'
    )
  })

  it('shows raw HTML as text', () => {
    const html = renderLighthouseMarkdownHtml('Hi <script>alert(1)</script>')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('drops unsafe link targets and images', () => {
    expect(renderLighthouseMarkdownHtml('[x](javascript:alert(1))')).not.toContain('href')
    expect(renderLighthouseMarkdownHtml('[x](https://web.dev)')).toContain('href="https://web.dev"')
    expect(renderLighthouseMarkdownHtml('![alt](https://x/y.png)')).not.toContain('<img')
  })
})
