import { describe, it, expect } from 'vitest'
import { createMd } from './markdown'

describe('mermaid 占位', () => {
  const md = createMd()
  it('mermaid 围栏输出占位', () => {
    const h = md.render('```mermaid\ngraph TD\nA-->B\n```')
    expect(h).toContain('<pre class="mermaid">'); expect(h).toContain('A--&gt;B'); expect(h).not.toContain('hljs')
  })
})
