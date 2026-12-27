import { describe, it, expect } from 'vitest'
import { renderMarkdown } from './index'
import { buildToc, type TocItem } from './toc'

// 展平 TocItem 树（id 断言辅助）
function flatten(items: TocItem[]): Array<{ level: number; text: string; id: string }> {
  return items.flatMap(i => [{ level: i.level, text: i.text, id: i.id }, ...flatten(i.children)])
}

describe('TOC 层级提取', () => {
  it('层级嵌套正确（h1>h2>h3 与同级归组）', () => {
    const { toc } = renderMarkdown('# 总览\n\n## 安装\n\n### 前置要求\n\n## 配置\n\n# 结语\n')
    expect(toc).toEqual([
      {
        level: 1, text: '总览', id: '总览', children: [
          { level: 2, text: '安装', id: '安装', children: [{ level: 3, text: '前置要求', id: '前置要求', children: [] }] },
          { level: 2, text: '配置', id: '配置', children: [] },
        ],
      },
      { level: 1, text: '结语', id: '结语', children: [] },
    ])
  })

  it('同名标题 slug 去重 -1 后缀', () => {
    const { toc, html } = renderMarkdown('## 概述\n\n## 概述\n\n### 概述\n')
    // 第三个「概述」是 h3，嵌在前一个 h2 之下，需展平后比较
    expect(flatten(toc).map(i => i.id)).toEqual(['概述', '概述-1', '概述-2'])
    // HTML 锚点 id 与 TOC id 一致
    expect(html).toContain('id="概述"')
    expect(html).toContain('id="概述-1"')
    expect(html).toContain('id="概述-2"')
  })

  it('TOC id 与渲染 HTML 的锚点 id 一一对应', () => {
    const { toc, html } = renderMarkdown('# 甲\n\n## 乙\n\n### 丙\n')
    for (const { id } of flatten(toc)) expect(html).toContain(`id="${id}"`)
  })

  it('标题内联格式被剥除，TOC 仅保留纯文本', () => {
    const { toc } = renderMarkdown('## **加粗** 与 `code` 混排\n')
    expect(toc[0].text).toBe('加粗 与 code 混排')
  })

  it('标题不写 tabindex（tabIndex:false）', () => {
    const { html } = renderMarkdown('# 甲\n')
    expect(html).not.toContain('tabindex')
  })

  it('无标题文档 toc 为空数组', () => {
    expect(renderMarkdown('普通段落，无标题。\n').toc).toEqual([])
  })
})

describe('buildToc 树构建', () => {
  it('空输入返回空数组', () => expect(buildToc([])).toEqual([]))
  it('跳级（h1 直接到 h3）仍正确成嵌套', () => {
    const toc = buildToc([
      { level: 1, text: '甲', id: '甲' },
      { level: 3, text: '丙', id: '丙' },
    ])
    expect(toc).toHaveLength(1)
    expect(toc[0].children[0].level).toBe(3)
  })
  it('回退到上级（h3 → h1）', () => {
    const toc = buildToc([
      { level: 1, text: '甲', id: '甲' },
      { level: 3, text: '丙', id: '丙' },
      { level: 1, text: '丁', id: '丁' },
    ])
    expect(toc.map(t => t.text)).toEqual(['甲', '丁'])
  })
})
