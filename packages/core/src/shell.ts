// 宿主壳层（无框架，Chrome / VSCode WebView 共用）：
//   applyTheme —— 把主题写入 <html data-theme>，auto 模式经 matchMedia 监听系统切换；
//   createTocPanel —— 可折叠目录面板 DOM。
// CSS 变量双通道见 theme.css：data-theme="light|dark" 显式通道 + prefers-color-scheme 自动通道。
import type { TocItem } from './toc'
import { mountChartFigure, type EchartsFigure } from './echarts'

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

// 悬浮折叠面板结构：<nav class="mdmo-toc"> [button chip 切换] + [div.mdmo-toc__list-wrap > ul 嵌套列表]，
// 位置由 theme.css 钉在左下角（终审跟进 #4 迭代）；折叠态由 nav 的 mdmo-toc--collapsed
// class 表达，aria-expanded 同步；默认折叠——浮层不遮挡正文。
// wrap 在 theme.css 里绝对定位脱流：chip 尺寸恒定不漂移，面板以 transform+opacity 浮起，
// 见 theme.css。
// 交互约定（展开态）：点击面板外 / Esc → 收起；点条目 → 平滑滚动到标题 + 面板自动收起
// （不改 location.hash，原生锚点的瞬跳与 URL 污染都不要）。
export function createTocPanel(toc: readonly TocItem[]): HTMLElement {
  const nav = document.createElement('nav')
  nav.className = 'mdmo-toc mdmo-toc--collapsed'

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'mdmo-toc__toggle'
  button.setAttribute('aria-expanded', 'false')
  button.textContent = '目录'

  const wrap = document.createElement('div')
  wrap.className = 'mdmo-toc__list-wrap'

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
  wrap.appendChild(list)

  // 展开期间的 document 级监听（点外关闭 + Esc）用 AbortController 管理：
  // 每次展开新建 controller 挂监听，收起即 abort 摘除（AbortController 是一次性的——
  // 复用同一个实例会让第二轮展开挂上死监听，点外/Esc 全失灵）；面板被宿主移除
  // （VSCode 重渲染）而监听尚挂时，处理器入口检测 !isConnected 自行 abort——零残留。
  let expandedOnly: AbortController | null = null

  function collapse(): void {
    nav.classList.add('mdmo-toc--collapsed')
    button.setAttribute('aria-expanded', 'false')
    expandedOnly?.abort()
    expandedOnly = null
  }
  function expand(): void {
    nav.classList.remove('mdmo-toc--collapsed')
    button.setAttribute('aria-expanded', 'true')
    expandedOnly?.abort() // 防御：重复 expand 不叠听
    expandedOnly = new AbortController()
    document.addEventListener('click', onDocClick, { signal: expandedOnly.signal })
    document.addEventListener('keydown', onKey, { signal: expandedOnly.signal })
  }
  function detachIfOrphan(): boolean {
    if (nav.isConnected) return false
    expandedOnly?.abort()
    expandedOnly = null
    return true
  }
  function onDocClick(e: MouseEvent): void {
    if (detachIfOrphan()) return
    // 面板内点击交给各自的处理器（按钮切换 / 条目滚动），不算「外部」
    if (e.target instanceof Element && nav.contains(e.target)) return
    collapse()
  }
  function onKey(e: KeyboardEvent): void {
    if (detachIfOrphan()) return
    if (e.key === 'Escape') collapse()
  }

  button.addEventListener('click', () => {
    if (nav.classList.contains('mdmo-toc--collapsed')) expand()
    else collapse()
  })

  // 条目跳转：href 属性原样存 `#id`（未百分号编码），直接读属性取 id，
  // 不走 link.hash（中日韩 id 会被浏览器编码成转义序列，getElementById 对不上）
  list.addEventListener('click', (e) => {
    const link = e.target instanceof Element ? e.target.closest('a') : null
    if (!link) return
    e.preventDefault()
    const href = link.getAttribute('href') ?? ''
    if (href.startsWith('#')) {
      document.getElementById(href.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    collapse()
  })

  nav.appendChild(button)
  nav.appendChild(wrap)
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
// （宿主在 hydrateMermaid 完成后调用）。按钮挂在 pre 外层的包装 div 上（非滚动容器内）——
// 宽图/高图横向或纵向滚动时按钮始终钉在可视区右上角。openDiagramLightbox 用纯 CSS 覆盖层
// 铺满视口展示图表克隆——刻意不用 Fullscreen API（VSCode webview iframe 沙箱无
// allow-fullscreen），两端行为一致。缩放改用 svg 原生宽高属性（带 viewBox 等比缩放）：
// CSS zoom 在 Chromium 有重绘/命中偏移怪癖（内容向原点方向闪烁），transform 又不参与
// 布局（滚动区不随缩放增长）；宽高属性两者皆无。默认以「适应」打开（整图可见）。
// opts.echarts 存在时扩接 echarts 通道：已水合的 figure.mdmo-echarts 同款包裹 + 按钮
// （无 opts 时与旧签名行为完全等价——mermaid 分支零变化）。
export interface EnhanceDiagramsOptions {
  echarts?: { sandboxUrl: string; theme: 'light' | 'dark' }
}

export function enhanceDiagrams(root: ParentNode, opts?: EnhanceDiagramsOptions): void {
  const pres = root.querySelectorAll('pre.mermaid')
  for (const pre of Array.from(pres)) {
    if (pre.querySelector('svg') === null) continue // 未水合占位不误加
    if (pre.parentElement?.classList.contains('mdmo-diagram-wrap')) continue // 幂等
    const wrap = document.createElement('div')
    wrap.className = 'mdmo-diagram-wrap'
    pre.replaceWith(wrap)
    wrap.append(pre)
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
    wrap.appendChild(btn)
  }

  // echarts 分支：figure 已由 hydrateEcharts 挂 __mdmoSource/__mdmoHeight，按钮直接消费，
  // 不回查 DOM。同款 wrap+按钮（mermaid 分支的复制品，特意的零接触——那边不许动）。
  const ec = opts?.echarts
  if (!ec) return
  const figs = root.querySelectorAll('figure.mdmo-echarts')
  for (const fig of Array.from(figs)) {
    if (fig.closest('.mdmo-diagram-wrap')) continue // 幂等（已包进 wrap 的不再包）
    const wrap = document.createElement('div')
    wrap.className = 'mdmo-diagram-wrap'
    fig.replaceWith(wrap)
    wrap.append(fig)
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'mdmo-diagram__btn'
    btn.title = '全屏查看图表'
    btn.setAttribute('aria-label', '全屏查看图表')
    btn.textContent = '⛶'
    btn.addEventListener('click', () => {
      const f = fig as EchartsFigure
      openEchartsLightbox({
        source: f.__mdmoSource ?? '',
        height: f.__mdmoHeight ?? 360,
        sandboxUrl: ec.sandboxUrl,
        theme: ec.theme,
      })
    })
    wrap.appendChild(btn)
  }
}

export function openDiagramLightbox(sourceSvg: SVGSVGElement): void {
  const overlay = document.createElement('div')
  // 叠加 mdmo 容器类：灯箱不在 .mdmo 作用域内时（VSCode 灯箱挂 body），mermaid 的
  // CSS 打磨（边线标签 padding、流动动画、节点描边/悬停）也能全部生效；灯箱自身
  // 的背景规则声明在后、级联覆盖 .mdmo 的底色
  overlay.className = 'mdmo-lightbox mdmo'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-label', '图表全屏查看')

  const label = document.createElement('span')
  label.className = 'mdmo-lightbox__zoom-label'
  const stage = document.createElement('div')
  stage.className = 'mdmo-lightbox__stage'
  const inner = document.createElement('div')
  inner.className = 'mdmo-lightbox__inner'

  let scale = 1
  // 自然尺寸优先取 viewBox（mermaid 成图必带），svg 属性等比缩放（零 CSS zoom/transform）
  const vb = sourceSvg.viewBox.baseVal
  const natural = {
    w: vb.width || sourceSvg.width.baseVal.value || 1,
    h: vb.height || sourceSvg.height.baseVal.value || 1,
  }
  const hasViewBox = vb.width > 0
  const apply = (): void => {
    if (hasViewBox) {
      svgClone.setAttribute('width', String(natural.w * scale))
      svgClone.setAttribute('height', String(natural.h * scale))
    } else {
      inner.style.zoom = String(scale) // 兜底：无 viewBox 的 svg 退回 zoom
    }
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
  svgClone.removeAttribute('style') // 去掉 mermaid 可能内联的 max-width（与属性缩放冲突）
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
  // 适应：整图可见为上限，不放大；宿主环境不可测量（jsdom clientWidth=0）时保持 100%
  const fit = (): void => {
    if (stage.clientWidth <= 0) {
      scale = 1
      apply()
      return
    }
    scale = Math.max(0.2, Math.min(1, (stage.clientWidth - 32) / natural.w, (stage.clientHeight - 32) / natural.h))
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
  fit() // 默认适应：整图可见（大图不再只露顶部一条），不放大超 100%
  document.body.appendChild(overlay)
  apply()
}

// echarts 灯箱：与 mermaid 的静态 svg 克隆是两种架构——放大后开全新沙箱 iframe 按
// 同一协议重新水合（spec 决策 11），tooltip/数据缩放等交互全保留；关闭即 overlay 连同
// iframe 一起销毁，沙箱宇宙随之回收。复用 mdmo-lightbox 容器类与关闭条，仅「×」一个
// 按钮——图表响应式重渲放大，缩放条无意义。Esc（capture）/点空白/× 关闭。
export function openEchartsLightbox(spec: {
  source: string
  height: number
  sandboxUrl: string
  theme: 'light' | 'dark'
}): void {
  const overlay = document.createElement('div')
  // 叠加 mdmo 容器类：echarts 节的 iframe/loading/错误面板样式在灯箱里直接生效
  overlay.className = 'mdmo-lightbox mdmo'
  overlay.setAttribute('role', 'dialog')
  overlay.setAttribute('aria-label', '图表全屏查看')

  const bar = document.createElement('div')
  bar.className = 'mdmo-lightbox__bar'
  const close = (): void => {
    overlay.remove()
    document.removeEventListener('keydown', onKey, true)
  }
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close()
  }
  const closeBtn = document.createElement('button')
  closeBtn.type = 'button'
  closeBtn.className = 'mdmo-lightbox__btn mdmo-lightbox__close'
  closeBtn.textContent = '×'
  closeBtn.addEventListener('click', close)
  bar.appendChild(closeBtn)

  // 借 mountChartFigure 造 figure：loading → ready/error 状态机、load 后发 init、
  // message 防伪守卫全部复用。占位 pre 挂在游离 holder 里喂参数，replaceWith 后
  // figure 随 holder 游离，再入灯箱（holder 即弃）。
  const holder = document.createElement('div')
  const pre = document.createElement('pre')
  pre.setAttribute('data-height', String(spec.height))
  pre.textContent = spec.source
  holder.appendChild(pre)
  const { figure } = mountChartFigure(pre, spec.theme, { sandboxUrl: spec.sandboxUrl })
  figure.classList.add('mdmo-echarts--lightbox')
  // 放大定高：min(86vh, max(原高×1.4, 480px))——vh 表达不了 ×1.4 合同，JS 算 px 内联
  const vh = document.defaultView?.innerHeight ?? 768
  const px = Math.round(Math.min(vh * 0.86, Math.max(spec.height * 1.4, 480)))
  figure.style.height = `${px}px`

  // 只认 overlay 本体为「空白」：点图表（要交互）与关闭条都不触发关闭
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close()
  })
  document.addEventListener('keydown', onKey, true)

  overlay.append(bar, figure)
  document.body.appendChild(overlay)
}
