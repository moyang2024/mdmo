import { describe, it, expect } from 'vitest'
import { renderMarkdown } from './index'
import { extractFrontmatter, renderFrontmatterTable } from './frontmatter'

// 方案 B(元数据表,GitHub 风):文档开头的 YAML frontmatter 渲染为
// mdmo 风格键值表;数组值渲染芯片组;病态输入整体回退现状渲染,绝不抛。

describe('extractFrontmatter 提取与最小 YAML 解析', () => {
  it('非 --- 开头的文档返回 null(无 frontmatter)', () => {
    expect(extractFrontmatter('# 标题\n正文\n')).toBeNull()
  })

  it('开栏后无闭栏(仅一条 hr)返回 null,按普通文档渲染', () => {
    expect(extractFrontmatter('---\nname: foo\n正文继续\n')).toBeNull()
  })

  it('基础标量:顶层 key: value', () => {
    const fm = extractFrontmatter('---\nname: using-superpowers\ndescription: Use when starting\n---\n# 正文\n')
    expect(fm).not.toBeNull()
    expect(fm!.data).toEqual({ name: 'using-superpowers', description: 'Use when starting' })
    expect(fm!.body).toBe('# 正文\n')
  })

  it('值剥离成对外层引号', () => {
    const fm = extractFrontmatter('---\nname: "foo bar"\ntype: \'process\'\n---\n')
    expect(fm!.data).toEqual({ name: 'foo bar', type: 'process' })
  })

  it('行内数组 tools: [Read, Grep] → 字符串数组', () => {
    const fm = extractFrontmatter('---\ntools: [Read, Grep, Glob]\n---\n')
    expect(fm!.data).toEqual({ tools: ['Read', 'Grep', 'Glob'] })
  })

  it('块状数组(缩进 - 项)→ 同样的字符串数组', () => {
    const fm = extractFrontmatter('---\ntools:\n  - Read\n  - Grep\n---\n')
    expect(fm!.data).toEqual({ tools: ['Read', 'Grep'] })
  })

  it('一层嵌套拍平为 key.sub', () => {
    const fm = extractFrontmatter('---\nmetadata:\n  type: process\n  version: 7.0.0\n---\n')
    expect(fm!.data).toEqual({ 'metadata.type': 'process', 'metadata.version': '7.0.0' })
  })

  it('空 frontmatter(--- 紧跟 ---)返回空 data 而非 null', () => {
    const fm = extractFrontmatter('---\n---\n正文\n')
    expect(fm).not.toBeNull()
    expect(fm!.data).toEqual({})
  })

  it('全行注释(# 开头)跳过', () => {
    const fm = extractFrontmatter('---\n# 注释\nname: foo\n---\n')
    expect(fm!.data).toEqual({ name: 'foo' })
  })

  it('CRLF 行尾容忍', () => {
    const fm = extractFrontmatter('---\r\nname: foo\r\n---\r\n正文\r\n')
    expect(fm!.data).toEqual({ name: 'foo' })
    expect(fm!.body).toBe('正文\n')
  })

  it('病态输入返回 null:未闭合行内数组', () => {
    expect(extractFrontmatter('---\ntools: [Read, Grep\n---\n')).toBeNull()
  })

  it('病态输入返回 null:同一块内混用子键与短横线项', () => {
    expect(extractFrontmatter('---\nmetadata:\n  type: process\n  - item\n---\n')).toBeNull()
  })

  it('病态输入返回 null:嵌套超过一层', () => {
    expect(extractFrontmatter('---\na:\n  b:\n    c: deep\n---\n')).toBeNull()
  })

  it('病态输入返回 null:短横线项未缩进', () => {
    expect(extractFrontmatter('---\ntools:\n- Read\n---\n')).toBeNull()
  })

  it('开栏必须是独立一行(--- 后跟文字不算 frontmatter)', () => {
    expect(extractFrontmatter('--- extra\nname: foo\n---\n')).toBeNull()
  })
})

describe('renderFrontmatterTable HTML(方案 B 元数据表)', () => {
  it('键列 th scope=row;单 token 值包 code 芯片', () => {
    const html = renderFrontmatterTable({ name: 'using-superpowers' })
    expect(html).toContain('<table class="mdmo-fm">')
    expect(html).toContain('<th scope="row">name</th>')
    expect(html).toContain('<td><code>using-superpowers</code></td>')
  })

  it('含空格的散文值走纯文本,不包 code', () => {
    const html = renderFrontmatterTable({ description: 'Use when starting any conversation' })
    expect(html).toContain('<td>Use when starting any conversation</td>')
    expect(html).not.toContain('<code>')
  })

  it('无空白但超长(如无空格中文散文)走纯文本——code 芯片只给 ≤20 字符的 token', () => {
    const long = '这是一个用于验证中文内容的描述——包含破折号与全角标点,以及较长的散文文本,全程无空白字符'
    const html = renderFrontmatterTable({ description: long })
    expect(html).not.toContain('<code>')
    expect(html).toContain(`<td>${long}</td>`)
  })

  it('20 字符边界:≤20 无空白包 code,>20 纯文本', () => {
    expect(renderFrontmatterTable({ a: 'x'.repeat(20) })).toContain('<code>')
    expect(renderFrontmatterTable({ a: 'x'.repeat(21) })).not.toContain('<code>')
  })

  it('数组值渲染为芯片组', () => {
    const html = renderFrontmatterTable({ tools: ['Read', 'Grep'] })
    expect(html).toContain('class="mdmo-fm__chips"')
    expect(html).toContain('<span class="mdmo-fm__chip">Read</span>')
    expect(html).toContain('<span class="mdmo-fm__chip">Grep</span>')
  })

  it('键与值均经 HTML 转义(防注入)', () => {
    const html = renderFrontmatterTable({ 'x<y': 'a"b&c' })
    expect(html).not.toContain('x<y')
    expect(html).not.toContain('a"b&c')
    expect(html).toContain('x&lt;y')
    expect(html).toContain('a&quot;b&amp;c')
  })

  it('空 data 返回空串(不渲染空表)', () => {
    expect(renderFrontmatterTable({})).toBe('')
  })

  it('空数组值渲染为空芯片组容器,行保留', () => {
    const html = renderFrontmatterTable({ tools: [] })
    expect(html).toContain('class="mdmo-fm__chips"')
    expect(html).not.toContain('<span class="mdmo-fm__chip">')
  })
})

describe('renderMarkdown 集成(frontmatter 元数据表)', () => {
  const skillDoc = [
    '---',
    'name: using-superpowers',
    'description: Use when starting any conversation',
    'tools: [Read, Grep]',
    'metadata:',
    '  type: process',
    '---',
    '# using-superpowers',
    '',
    '正文第一段。',
  ].join('\n')

  it('渲染为 mdmo-fm 表 + 正文照常渲染,表不含正文标题', () => {
    const { html, toc } = renderMarkdown(skillDoc)
    expect(html).toContain('<table class="mdmo-fm">')
    expect(html).toContain('<th scope="row">name</th>')
    expect(html).toContain('<span class="mdmo-fm__chip">Read</span>')
    expect(html).toContain('<td><code>process</code></td>')
    // 正文照常
    expect(html).toContain('<h1')
    expect(html).toContain('正文第一段')
    // TOC 只收正文标题,元数据不入目录
    expect(toc).toHaveLength(1)
    expect(toc[0].text).toBe('using-superpowers')
  })

  it('无 frontmatter 的文档输出不含 mdmo-fm(既有行为不变)', () => {
    const { html } = renderMarkdown('# 标题\n正文\n')
    expect(html).not.toContain('mdmo-fm')
    expect(html).toContain('<h1')
  })

  it('病态 frontmatter 回退现状渲染(两条 hr + 原文),不抛', () => {
    const { html } = renderMarkdown('---\ntools: [Read, Grep\n---\n正文\n')
    expect(html).not.toContain('mdmo-fm')
    expect(html).toContain('<hr')
    expect(html).toContain('tools: [Read, Grep')
  })

  it('frontmatter 值注入 HTML 会被消毒(不出现 script/事件属性)', () => {
    const { html } = renderMarkdown('---\nname: <script>alert(1)</script>\n---\n正文\n')
    expect(html).not.toContain('<script')
    expect(html).toContain('&lt;script&gt;')
  })

  it('文档中部 hr 不受影响', () => {
    const { html } = renderMarkdown('第一段\n\n---\n\n第二段\n')
    expect(html).not.toContain('mdmo-fm')
    expect(html).toContain('<hr')
  })
})
