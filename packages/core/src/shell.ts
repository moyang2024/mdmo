// 宿主壳层（无框架，Chrome / VSCode WebView 共用）：
//   applyTheme —— 把主题写入 <html data-theme>，auto 模式经 matchMedia 监听系统切换；
//   createTocPanel —— 可折叠目录面板 DOM。
// CSS 变量双通道见 theme.css：data-theme="light|dark" 显式通道 + prefers-color-scheme 自动通道。
import type { TocItem } from './toc'

export type ThemeMode = 'light' | 'dark' | 'auto'

// 当前 auto 监听的解除器：再次 applyTheme 时先解除，避免重复监听堆积
let detachAuto: (() => void) | null = null

export function applyTheme(doc: Document, theme: ThemeMode): void {
  detachAuto?.()
  detachAuto = null
  const root = doc.documentElement

  if (theme !== 'auto') {
    root.setAttribute('data-theme', theme)
    return
  }

  // auto：解析系统偏好并监听切换。无 matchMedia 的环境回退 data-theme="auto"，
  // 交给 theme.css 的 prefers-color-scheme 通道解析（行为等价，仅少了实时跟随）。
  const mq = doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)')
  if (!mq) {
    root.setAttribute('data-theme', 'auto')
    return
  }
  const sync = () => root.setAttribute('data-theme', mq.matches ? 'dark' : 'light')
  sync()
  mq.addEventListener('change', sync)
  detachAuto = () => mq.removeEventListener('change', sync)
}

// 悬浮折叠面板结构：<nav class="mdmo-toc"> [button 切换] + [ul 嵌套列表（锚点跳转）]，
// 位置由 theme.css 固定在右下角（终审跟进 #4）；折叠态由 nav 的 mdmo-toc--collapsed
// class 表达（CSS 控制显隐），aria-expanded 同步；默认折叠——浮层不遮挡正文。
export function createTocPanel(toc: readonly TocItem[]): HTMLElement {
  const nav = document.createElement('nav')
  nav.className = 'mdmo-toc mdmo-toc--collapsed'

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'mdmo-toc__toggle'
  button.setAttribute('aria-expanded', 'false')
  button.textContent = '目录'

  const list = document.createElement('ul')
  list.className = 'mdmo-toc__list'
  const appendItems = (items: readonly TocItem[], parent: HTMLElement): void => {
    for (const item of items) {
      const li = document.createElement('li')
      li.className = `mdmo-toc__item mdmo-toc__item--h${item.level}`
      const link = document.createElement('a')
      link.href = `#${item.id}`
      link.textContent = item.text
      li.appendChild(link)
      if (item.children.length > 0) {
        const sub = document.createElement('ul')
        appendItems(item.children, sub)
        li.appendChild(sub)
      }
      parent.appendChild(li)
    }
  }
  appendItems(toc, list)

  button.addEventListener('click', () => {
    const collapsed = nav.classList.toggle('mdmo-toc--collapsed')
    button.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
  })

  nav.appendChild(button)
  nav.appendChild(list)
  return nav
}

// 代码块增强（终审后跟进）：给 pre.mdmo-code 包头部条——语言标签（来自 language-xxx class，
// 无语言标 text）+ 复制按钮。渲染 HTML 保持纯净（快照与消毒面不动），交互在宿主把 DOM
// 插入页面后由本函数补齐；幂等（closest 守卫），重复调用不重复包裹。
export function enhanceCodeBlocks(root: ParentNode): void {
  const pres = root.querySelectorAll('pre.mdmo-code')
  for (const pre of Array.from(pres)) {
    if (pre.closest('.mdmo-code-block')) continue
    const code = pre.querySelector('code')
    const langMatch = /language-([\w+#.-]+)/.exec(code?.className ?? '')
    const lang = langMatch ? langMatch[1] : 'text'

    const bar = document.createElement('div')
    bar.className = 'mdmo-code__bar'
    const label = document.createElement('span')
    label.className = 'mdmo-code__lang'
    label.textContent = lang
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.className = 'mdmo-code__copy'
    copy.textContent = '复制'
    copy.addEventListener('click', () => {
      // code 文本自带末尾换行（markdown-it 块级输出），复制时去掉
      void copyText((code?.textContent ?? '').replace(/\n$/, ''), copy)
    })
    bar.append(label, copy)

    const block = document.createElement('figure')
    block.className = 'mdmo-code-block'
    pre.replaceWith(block)
    block.append(bar, pre)
  }
}

// Clipboard API 优先（安全上下文 + 用户手势）；不可用或失败降级隐藏 textarea + execCommand
async function copyText(text: string, button: HTMLButtonElement): Promise<void> {
  try {
    const clip = (globalThis as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } }).navigator
      ?.clipboard
    if (clip?.writeText) {
      await clip.writeText(text)
    } else {
      legacyCopy(text)
    }
    button.textContent = '已复制'
  } catch {
    try {
      legacyCopy(text)
      button.textContent = '已复制'
    } catch {
      button.textContent = '复制失败'
    }
  }
  setTimeout(() => {
    button.textContent = '复制'
  }, 1500)
}

function legacyCopy(text: string): void {
  const ta = document.createElement('textarea')
  ta.className = 'mdmo-copy-fallback'
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  ta.remove()
  if (!ok) throw new Error('execCommand copy failed')
}

// 图表灯箱（全屏查看 + 缩放）：enhanceDiagrams 给每个已水合的 mermaid 图表加全屏按钮
// （宿主在 hydrateMermaid 完成后调用）；openDiagramLightbox 用纯 CSS 覆盖层铺满视口展示
// 图表克隆——刻意不用 Fullscreen API（VSCode webview iframe 沙箱无 allow-fullscreen），
// 两端行为一致。缩放用 zoom（参与布局，滚动区随缩放正确增长）；Esc / 点击遮罩空白关闭。
export function enhanceDiagrams(root: ParentNode): void {
  const pres = root.querySelectorAll('pre.mermaid')
  for (const pre of Array.from(pres)) {
    if (pre.querySelector('svg') === null) continue // 未水合占位不误加
    if (pre.querySelector('.mdmo-diagram__btn')) continue // 幂等
    pre.classList.add('mdmo-diagram-host')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'mdmo-diagram__btn'
    btn.title = '全屏查看图表'
    btn.setAttribute('aria-label', '全屏查看图表')
    btn.textContent = '⛶'
    btn.addEventListener('click', () => {
      const svg = pre.querySelector('svg')
      if (svg) openDiagramLightbox(svg)
    })
    pre.appendChild(btn)
  }
}

export function openDiagramLightbox(sourceSvg: SVGSVGElement): void {
  const overlay = document.createElement('div')
  overlay.className = 'mdmo-lightbox'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-label', '图表全屏查看')

  const label = document.createElement('span')
  label.className = 'mdmo-lightbox__zoom-label'
  const stage = document.createElement('div')
  stage.className = 'mdmo-lightbox__stage'
  const inner = document.createElement('div')
  inner.className = 'mdmo-lightbox__inner'

  let scale = 1
  const apply = (): void => {
    inner.style.zoom = String(scale)
    label.textContent = `${Math.round(scale * 100)}%`
  }
  const zoomBy = (factor: number): void => {
    scale = Math.min(5, Math.max(0.2, scale * factor))
    apply()
  }

  const mkBtn = (cls: string, text: string, onClick: () => void): HTMLButtonElement => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = `mdmo-lightbox__btn ${cls}`
    b.textContent = text
    b.addEventListener('click', onClick)
    return b
  }

  const svgClone = sourceSvg.cloneNode(true) as SVGSVGElement
  svgClone.classList.add('mdmo-lightbox__svg')
  inner.appendChild(svgClone)
  stage.appendChild(inner)

  const bar = document.createElement('div')
  bar.className = 'mdmo-lightbox__bar'
  const close = (): void => {
    overlay.remove()
    document.removeEventListener('keydown', onKey, true)
  }
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close()
  }
  const fit = (): void => {
    const box = svgClone.getBoundingClientRect()
    scale = Math.min(1, (stage.clientWidth - 32) / (box.width || 1), (stage.clientHeight - 32) / (box.height || 1))
    apply()
  }
  bar.append(
    mkBtn('mdmo-lightbox__zoom-out', '−', () => zoomBy(1 / 1.2)),
    label,
    mkBtn('mdmo-lightbox__zoom-in', '+', () => zoomBy(1.2)),
    mkBtn('mdmo-lightbox__zoom-reset', '100%', () => {
      scale = 1
      apply()
    }),
    mkBtn('mdmo-lightbox__zoom-fit', '适应', fit),
    mkBtn('mdmo-lightbox__close', '×', close),
  )

  overlay.addEventListener('click', (e) => {
    if (e.target === stage || e.target === overlay) close()
  })
  stage.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2)
    },
    { passive: false },
  )
  document.addEventListener('keydown', onKey, true)

  overlay.append(bar, stage)
  document.body.appendChild(overlay)
  apply()
}
