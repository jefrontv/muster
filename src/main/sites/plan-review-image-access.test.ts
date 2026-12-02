import { describe, expect, it } from 'vitest'
import { join, resolve } from 'node:path'
import { planImagePaths } from './plan-review-image-access'

describe('planImagePaths', () => {
  const planPath = resolve('/work/site/docs/plan.md')

  it('resolves relative, absolute and html images next to the plan', () => {
    const content = [
      '![Staff](designs/staff%20view.png)',
      '![Visitor](<../shots/visitor.jpg> "Phone")',
      '<img src="./inline.webp" alt="x">',
      `![Abs](${resolve('/elsewhere/a.gif')})`
    ].join('\n')
    expect(planImagePaths(content, planPath)).toEqual([
      join(resolve('/work/site/docs/designs'), 'staff view.png'),
      resolve('/work/site/shots/visitor.jpg'),
      resolve('/elsewhere/a.gif'),
      resolve('/work/site/docs/inline.webp')
    ])
  })

  it('skips remote images and files that are not images', () => {
    const content = '![a](https://x.test/a.png) ![b](data:image/png;base64,AA) ![c](notes.md)'
    expect(planImagePaths(content, planPath)).toEqual([])
  })
})
