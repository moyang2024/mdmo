import { describe, it, expect } from 'vitest'
import { createMd } from './markdown'
import { highlightCode } from './highlight'

describe('代码高亮', () => {
  const md = createMd()

  it('js 代码块高亮', () => {
    const h = md.render('```js\nconst a = 1\n```')
    expect(h).toContain('hljs-keyword')
    expect(h).toContain('language-js')
  })

  it('未知语言降级转义', () => {
    const h = md.render('```nope\n<b>\n```')
    expect(h).toContain('&lt;b&gt;')
    expect(h).not.toContain('hljs-keyword')
  })

  it('fence 输出固定为 mdmo-code 包裹 + hljs code class', () => {
    const h = md.render('```js\nconst a = 1\n```')
    expect(h).toContain('<pre class="mdmo-code"><code class="hljs language-js">')
  })

  it('无语言 fence 降级为转义文本（无 hljs span）', () => {
    // DOMPurify 消毒会把文本节点中的 &quot; 规范化回字面双引号（见 markdown.test.ts），故引号按字面断言
    const h = md.render('```\n<b> & "x"\n```')
    expect(h).toContain('&lt;b&gt; &amp; "x"')
    expect(h).not.toContain('<span')
  })

  it('缩进代码块（4 空格）同样套 mdmo-code 主题样式', () => {
    const h = md.render('    const a = 1')
    expect(h).toContain('<pre class="mdmo-code"><code class="hljs">')
    expect(h).toContain('const a = 1')
  })

  it('未知语言 fence 同样无任何 hljs span', () => {
    const h = md.render('```nope\n<b>\n```')
    expect(h).not.toContain('<span')
  })

  it('hljs span class 经消毒后存活', () => {
    const h = md.render('```js\nconst a = 1\n```')
    expect(h).toContain('<span class="hljs-keyword">const</span>')
  })

  it('代码块内的 HTML 不会逃逸为真实标签', () => {
    const h = md.render('```html\n<script>alert(1)</script>\n```')
    // hljs 高亮会把 &lt;script&gt; 拆进多个 span，故断言「不存在真实 <script> 标签」这一安全性质
    expect(h).not.toMatch(/<script[\s>]/i)
    expect(h).toContain('mdmo-code')
    expect(h).toContain('hljs-tag')
  })

  it('多语言各取所需：python 高亮且 language 类正确', () => {
    const h = md.render('```python\ndef f(x):\n    return x\n```')
    expect(h).toContain('hljs-keyword')
    expect(h).toContain('language-python')
  })

  it('highlightCode 纯函数：已知语言返回 span，未知/空语言返回转义文本', () => {
    expect(highlightCode('const a = 1', 'js')).toContain('<span class="hljs-keyword">')
    expect(highlightCode('<b>', 'nope')).toBe('&lt;b&gt;')
    expect(highlightCode('<b>', '')).toBe('&lt;b&gt;')
  })
})
