import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect, vi, afterEach } from 'vitest'
import DOMPurify from 'dompurify'
import { renderMarkdown, applyTheme, createTocPanel, decodeText, enhanceCodeBlocks, enhanceDiagrams } from './index'
import { createMd } from './markdown'
import type { TocItem } from './toc'

// 样例与测试文件相对位置：packages/core/src → 仓库根 samples/
// 用 vitest 提供的 import.meta.dirname（真实路径）而非 URL 相对解析——
// jsdom 环境的 global URL 与 node:url 的 fileURLToPath 不兼容
const samplesDir = resolve((import.meta as ImportMeta & { dirname: string }).dirname, '../../../samples')
const fullMd = readFileSync(resolve(samplesDir, 'full.md'), 'utf8')

// 展平 TocItem 树（层级/编号断言辅助）
function flatten(items: readonly TocItem[]): TocItem[] {
  return items.flatMap(i => [i, ...flatten(i.children)])
}

describe('renderMarkdown 公共 API', () => {
  it('空输入返回 {html:"",toc:[]} 且不抛错', () => {
    expect(renderMarkdown('')).toEqual({ html: '', toc: [] })
  })

  it('样例全功能渲染：表格/公式/mermaid/高亮/md 链接/图片', () => {
    const { html, toc } = renderMarkdown(fullMd)
    expect(html).toContain('<table>')
    expect(html).toContain('katex')
    expect(html).toContain('class="mermaid"')
    expect(html).toContain('hljs')
    expect(html).toContain('data-mdmo-href="./gbk-sample.md"')
    expect(html).toContain('src="./sample-image.png"')
    // 全功能样例必有 4 级标题嵌套
    expect(Math.max(...flatten(toc).map(t => t.level))).toBeGreaterThanOrEqual(4)
  })

  it('样例渲染结果快照（结构回归钉住）', () => {
    expect(renderMarkdown(fullMd)).toMatchSnapshot()
  })

  it('样例 TOC id 与渲染 HTML 锚点一一对应，同名标题按 -1 递增', () => {
    const { html, toc } = renderMarkdown(fullMd)
    const ids = flatten(toc).map(t => t.id)
    for (const id of ids) expect(html).toContain(`id="${id}"`)
    expect(ids.filter(i => i === '示例')).toEqual(['示例'])
    expect(ids).toContain('示例-1')
  })

  it('GBK 样例经 decodeText 解码后可渲染', () => {
    const bytes = new Uint8Array(readFileSync(resolve(samplesDir, 'gbk-sample.md')))
    const text = decodeText(bytes)
    expect(text).toContain('GBK')
    expect(renderMarkdown(text).html).toContain('<h1')
  })

  it('位置映射保留：heading_open token 携带源码行号', () => {
    // 简报将 heading_open 的 map 记作 [[0,1]]；markdown-it 14 的 Token.map 实际为
    // [startLine, endLine] 扁平对（'heading_open' 行 0 → [0,1]），语义等价，按真实 API 钉住
    // env 传 undefined：保持「裸 parse 不带 env」路径（anchor 需 env 兜底初始化，见 markdown.ts）
    const tokens = createMd().parse('# h\n', undefined)
    const open = tokens.find(t => t.type === 'heading_open')
    expect(open?.map).toEqual([0, 1])
    // 多行文档行号继续正确（管线未丢弃行号信息）；'## b' 位于第 5 行（0 起）→ [4,5]
    const tokens2 = createMd().parse('# a\n\n正文\n\n## b\n', undefined)
    const open2 = tokens2.find(t => t.type === 'heading_open' && t.tag === 'h2')
    expect(open2?.map).toEqual([4, 5])
  })

  it('性能：~500KB 文档渲染 < 1000ms', () => {
    // 段落型重复单元（贴近真实笔记密度，少量行内元素），循环撑到 ~500KB
    const section =
      '## 性能段落\n\n这是一段较长的普通中文文本，用来撑起文档体积。包含 *强调*、`行内代码` 与 [链接](./x.md) 等少量行内元素，' +
      '其余为纯文字，尽量贴近真实笔记文档的排版密度，渲染管线覆盖段落切分、行内解析与消毒全流程。\n\n'
    const big = '# 性能测试\n\n' + section.repeat(Math.ceil((500 * 1024) / section.length))
    expect(big.length).toBeGreaterThanOrEqual(500 * 1024)
    const t0 = performance.now()
    const { html } = renderMarkdown(big)
    const ms = performance.now() - t0
    expect(html.length).toBeGreaterThan(500 * 1024)
    // 实测 ~450-500ms（含 DOMPurify 消毒）；阈值按简报钉住，余量留给 CI 慢机
    expect(ms).toBeLessThan(1000)
  })
})

describe('renderInline 消毒包裹', () => {
  it('renderInline 输出同样过 DOMPurify（与 render 一致）', () => {
    const html = createMd().renderInline('<script>1</script>**b**')
    expect(html).not.toContain('script')
    expect(html).toContain('<strong>')
  })
})

describe('DOMPurify isSupported 守卫', () => {
  it('isSupported=false 显式抛错，拒绝静默降级', () => {
    // isSupported 是布尔数据属性（非函数，无法 vi.spyOn），直接改写后恢复
    const original = DOMPurify.isSupported
    Object.defineProperty(DOMPurify, 'isSupported', { value: false, configurable: true })
    try {
      expect(() => createMd().render('正文')).toThrow(/DOMPurify/)
    } finally {
      Object.defineProperty(DOMPurify, 'isSupported', { value: original, writable: true, configurable: true })
    }
  })
})

describe('shell：applyTheme', () => {
  it('light/dark 直接设 data-theme', () => {
    applyTheme(document, 'light')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
    applyTheme(document, 'dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
  })

  it('auto 经 matchMedia 解析为系统偏好（jsdom 为浅色）', () => {
    applyTheme(document, 'auto')
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })

  it('auto 挂 matchMedia 监听，系统切换时跟随', () => {
    const listeners: Array<() => void> = []
    const mq = {
      matches: true,
      addEventListener: (_: string, cb: () => void) => listeners.push(cb),
      removeEventListener: (_: string, cb: () => void) => {
        const i = listeners.indexOf(cb)
        if (i >= 0) listeners.splice(i, 1)
      },
    }
    const spy = vi.spyOn(window, 'matchMedia').mockReturnValue(mq as unknown as MediaQueryList)
    try {
      applyTheme(document, 'auto')
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
      mq.matches = false
      listeners.forEach(l => l())
      expect(document.documentElement.getAttribute('data-theme')).toBe('light')
      // 切到显式主题后解除监听：再触发 change 事件不再改写
      applyTheme(document, 'dark')
      listeners.forEach(l => l())
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    } finally {
      spy.mockRestore()
    }
  })
})

describe('shell：createTocPanel', () => {
  const toc: TocItem[] = [
    {
      level: 1, text: '甲', id: '甲', children: [
        { level: 2, text: '乙', id: '乙', children: [] },
      ],
    },
  ]

  it('返回 <nav class="mdmo-toc"> 折叠面板（按钮 + 锚点列表）', () => {
    const panel = createTocPanel(toc)
    expect(panel.tagName).toBe('NAV')
    expect(panel.className).toContain('mdmo-toc')
    const button = panel.querySelector('button')
    expect(button).toBeTruthy()
    const links = [...panel.querySelectorAll('a')]
    expect(links.map(a => a.getAttribute('href'))).toEqual(['#甲', '#乙'])
    expect(links.map(a => a.textContent)).toEqual(['甲', '乙'])
    // 层级由嵌套列表表达
    expect(panel.querySelectorAll('ul ul')).toHaveLength(1)
  })

  it('悬浮面板默认折叠，点击展开/再折叠', () => {
    const panel = createTocPanel(toc)
    const button = panel.querySelector('button') as HTMLButtonElement
    expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(true)
    expect(button.getAttribute('aria-expanded')).toBe('false')
    button.click()
    expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(false)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    button.click()
    expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(true)
    expect(button.getAttribute('aria-expanded')).toBe('false')
  })

  it('空 TOC 仍返回合法面板', () => {
    const panel = createTocPanel([])
    expect(panel.tagName).toBe('NAV')
    expect(panel.querySelectorAll('a')).toHaveLength(0)
  })

  // —— 交互行为（点外/Esc 收起、条目滚动自动收起）：需面板真实挂进 document，
  //    用例间清空 body——残留监听器检测到面板已断连会自行解绑（生产语义），
  //    不会串扰后续用例
  describe('交互：展开期间的外部关闭与条目跳转', () => {
    const toc: TocItem[] = [
      {
        level: 1, text: '甲', id: '甲', children: [
          { level: 2, text: '乙', id: '乙', children: [] },
        ],
      },
    ]

    afterEach(() => {
      document.body.innerHTML = ''
    })

    function mount(): { panel: HTMLElement; button: HTMLButtonElement } {
      const panel = createTocPanel(toc)
      document.body.appendChild(panel)
      return { panel, button: panel.querySelector('button') as HTMLButtonElement }
    }

    it('展开时点击面板外部收起（aria-expanded 同步）', () => {
      const { panel, button } = mount()
      button.click()
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(false)
      document.body.click() // target=body，不在面板内
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(true)
      expect(button.getAttribute('aria-expanded')).toBe('false')
    })

    it('点击面板内部（非按钮非条目）不被外部关闭逻辑误收', () => {
      const { panel } = mount()
      const button = panel.querySelector('button') as HTMLButtonElement
      button.click()
      panel.click() // target=nav 自身
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(false)
    })

    it('收起后再展开：点外收起监听仍生效（监听必须随展开重新挂载）', () => {
      const { panel, button } = mount()
      button.click()
      document.body.click()
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(true)
      button.click()
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(false)
      document.body.click() // 第二轮：一次性 signal 的实现在这里失灵
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(true)
    })

    it('收起后再展开：Esc 监听仍生效', () => {
      const { panel, button } = mount()
      button.click()
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(true)
      button.click()
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(true)
    })

    it('展开时按 Esc 收起', () => {
      const { panel } = mount()
      ;(panel.querySelector('button') as HTMLButtonElement).click()
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(false)
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(true)
    })

    it('点击条目：preventDefault（不改 hash）+ 目标标题平滑滚动 + 面板自动收起', () => {
      document.body.innerHTML = '<h2 id="乙">乙</h2>'
      const { panel } = mount()
      const link = panel.querySelector('a[href="#乙"]') as HTMLAnchorElement
      const target = document.getElementById('乙') as HTMLElement
      const scrollSpy = vi.fn()
      target.scrollIntoView = scrollSpy // jsdom 未实现 scrollIntoView，替身注入
      const ev = new MouseEvent('click', { bubbles: true, cancelable: true })
      const pd = vi.spyOn(ev, 'preventDefault')
      link.dispatchEvent(ev)
      expect(pd).toHaveBeenCalled()
      expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(true)
    })

    it('目标标题不在文档时点击条目仍 preventDefault + 收起，不抛错', () => {
      const { panel } = mount()
      ;(panel.querySelector('button') as HTMLButtonElement).click() // 先展开，收起断言才有效
      const link = panel.querySelector('a[href="#乙"]') as HTMLAnchorElement
      expect(() => link.click()).not.toThrow()
      expect(panel.classList.contains('mdmo-toc--collapsed')).toBe(true)
    })

    it('列表包在 .mdmo-toc__list-wrap 里（CSS 高度过渡动画的载体）', () => {
      const { panel } = mount()
      const wrap = panel.querySelector('.mdmo-toc__list-wrap')
      expect(wrap).toBeTruthy()
      expect(wrap?.querySelector('ul.mdmo-toc__list')).toBeTruthy()
    })
  })
})

describe('shell：enhanceCodeBlocks（代码块语言标签 + 复制按钮）', () => {
  it('为每个代码块加头部条：语言标签来自 language-xxx class，无语言标 text；重复调用幂等', () => {
    const { html } = renderMarkdown('```js\nconst a = 1\n```\n\n```\nplain\n```')
    const root = document.createElement('div')
    root.innerHTML = html
    enhanceCodeBlocks(root)
    expect(root.querySelectorAll('.mdmo-code-block')).toHaveLength(2)
    expect([...root.querySelectorAll('.mdmo-code__lang')].map(e => e.textContent)).toEqual(['js', 'text'])
    enhanceCodeBlocks(root)
    expect(root.querySelectorAll('.mdmo-code-block')).toHaveLength(2)
  })

  it('点击复制按钮把代码文本写入剪贴板（去掉末尾换行）', async () => {
    const { html } = renderMarkdown('```js\nconst a = 1\n```')
    const root = document.createElement('div')
    root.innerHTML = html
    enhanceCodeBlocks(root)
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    ;(root.querySelector('.mdmo-code__copy') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith('const a = 1'))
  })

  it('无 Clipboard API 时降级 execCommand：不抛错、辅助节点清理', () => {
    const { html } = renderMarkdown('```\nplain text\n```')
    const root = document.createElement('div')
    root.innerHTML = html
    document.body.appendChild(root)
    enhanceCodeBlocks(root)
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    document.execCommand = vi.fn(() => true) as unknown as typeof document.execCommand
    expect(() => (root.querySelector('.mdmo-code__copy') as HTMLButtonElement).click()).not.toThrow()
    expect(document.execCommand).toHaveBeenCalledWith('copy')
    expect(document.querySelectorAll('.mdmo-copy-fallback')).toHaveLength(0)
    root.remove()
  })
})

describe('shell：图表灯箱（全屏查看 + 缩放）', () => {
  function diagramRoot(): HTMLElement {
    const { html } = renderMarkdown('```mermaid\ngraph TD\nA-->B\n```')
    const root = document.createElement('div')
    root.innerHTML = html
    // 模拟水合完成：占位内已有 svg（enhanceDiagrams 只认已水合图表）
    root.querySelectorAll('pre.mermaid').forEach((pre) => {
      pre.innerHTML = '<svg viewBox="0 0 10 10" width="10" height="10"></svg>'
    })
    document.body.appendChild(root)
    return root
  }

  it('enhanceDiagrams 给每个图表加全屏按钮且幂等（未水合的占位不加）', () => {
    const root = diagramRoot()
    enhanceDiagrams(root)
    expect(root.querySelectorAll('.mdmo-diagram__btn')).toHaveLength(1)
    enhanceDiagrams(root)
    expect(root.querySelectorAll('.mdmo-diagram__btn')).toHaveLength(1)
    // 按钮 + pre 被包装进非滚动容器（宽/高图滚动时按钮始终可达）
    const wrap = root.querySelector('.mdmo-diagram-wrap')
    expect(wrap).toBeTruthy()
    expect(wrap?.querySelector('pre.mermaid')).toBeTruthy()
    expect(wrap?.querySelector('.mdmo-diagram__btn')).toBeTruthy()
    // 未水合占位（无 svg）不误加
    const empty = document.createElement('div')
    empty.innerHTML = '<pre class="mermaid">graph TD</pre>'
    enhanceDiagrams(empty)
    expect(empty.querySelectorAll('.mdmo-diagram__btn')).toHaveLength(0)
    root.remove()
  })

  it('openDiagramLightbox 创建覆盖层：克隆 svg、缩放控件、Esc 关闭', () => {
    const root = diagramRoot()
    enhanceDiagrams(root)
    ;(root.querySelector('.mdmo-diagram__btn') as HTMLButtonElement).click()
    const overlay = document.querySelector('.mdmo-lightbox') as HTMLElement
    expect(overlay).toBeTruthy()
    expect(overlay.querySelector('svg')).toBeTruthy()
    expect(overlay.querySelector('.mdmo-lightbox__zoom-label')?.textContent).toContain('100')
    ;(overlay.querySelector('.mdmo-lightbox__zoom-in') as HTMLButtonElement).click()
    expect(overlay.querySelector('.mdmo-lightbox__zoom-label')?.textContent).toContain('120')
    // 缩放走 svg 原生宽高属性（非 CSS zoom/transform）：viewBox 10 → 12
    const lbSvg = overlay.querySelector('svg') as SVGSVGElement
    expect(lbSvg.getAttribute('width')).toBe('12')
    expect(lbSvg.getAttribute('height')).toBe('12')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(document.querySelector('.mdmo-lightbox')).toBeNull()
    root.remove()
  })

  it('点击遮罩空白处关闭（点 svg 本身不关）', () => {
    const root = diagramRoot()
    enhanceDiagrams(root)
    ;(root.querySelector('.mdmo-diagram__btn') as HTMLButtonElement).click()
    const overlay = document.querySelector('.mdmo-lightbox') as HTMLElement
    ;(overlay.querySelector('.mdmo-lightbox__stage') as HTMLElement).click()
    expect(document.querySelector('.mdmo-lightbox')).toBeNull()
    root.remove()
  })
})
