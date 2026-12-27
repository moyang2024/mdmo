import { describe, it, expect } from 'vitest'
import { createMd } from './markdown'

describe('数学公式（KaTeX / texmath dollars）', () => {
  const md = createMd()
  it('行内公式', () => expect(md.render('$E=mc^2$')).toContain('katex'))
  it('块级公式', () => expect(md.render('$$\n\\int_0^1 x dx\n$$')).toContain('katex-display'))
  it('公式输出经消毒后存活', () => expect(md.render('$a_1$')).toContain('class="katex"')) // 隐含证明消毒不误伤
  it('非法公式不抛错', () => expect(() => md.render('$\\bad{$')).not.toThrow())
  it('<math> 与 style= 经消毒存活（Task 5 派发补断言）', () => {
    const h = md.render('$$\n\\int_0^1 x dx\n$$')
    expect(h).toContain('<math')
    expect(h).toContain('style=')
  })
})
