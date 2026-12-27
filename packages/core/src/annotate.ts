/**
 * 批注模式：渲染页上方的临时演示画笔（spec: docs/superpowers/specs/2026-12-28-annotate-mode-design.md）。
 *
 * 单例架构：状态即 DOM——激活/工具态以 class 挂在根节点，墨迹是 layer 内 SVG 的 path 子节点。
 * 宿主每次渲染后调 mountAnnotate()：首调构建，再调摘下重挂（同一节点）——墨迹与会话态随节点
 * 存活，跨宿主重渲染（Chrome 整文档替换 / VSCode 逐字节重渲染）自然保留（spec 决策 12）。
 * 坐标系 = 文档坐标（SVG viewBox 同 scrollWidth/scrollHeight），滚动随内容；零持久化，关页即清。
 */

let root: HTMLDivElement | null = null
let layer: HTMLDivElement | null = null
let svg: SVGSVGElement | null = null
let bar: HTMLDivElement | null = null
let fab: HTMLButtonElement | null = null

// 墨迹常量（spec 约束 4：颜色是用户选择，不随主题变化；双主题可读）
const COLORS = ['#E5484D', '#F0B429', '#3E63DD']
const WIDTHS = [3, 6]
const SVG_NS = 'http://www.w3.org/2000/svg'

// 会话选择态：色/粗细下标（随单例存活 = 跨重渲染保留）
let colorIdx = 0
let widthIdx = 0
// 进行中的一笔
let drawing = false
let cur: SVGPathElement | null = null
let prevX = 0
let prevY = 0

/** client 坐标 → 文档坐标（滚动补偿）。 */
function docPos(e: MouseEvent): [number, number] {
  return [e.clientX + window.scrollX, e.clientY + window.scrollY]
}

/** 覆盖层尺寸同步为当前文档尺寸（width/height/viewBox 三处一致，坐标恒为文档 px）。 */
function syncSize(): void {
  if (!svg) return
  const w = document.documentElement.scrollWidth
  const h = document.documentElement.scrollHeight
  svg.setAttribute('width', String(w))
  svg.setAttribute('height', String(h))
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
}

/** 激活态即根节点 class：CSS 据此分层（idle 998 / 激活 1001）并显隐 FAB 与工具条。 */
function setActive(on: boolean): void {
  root?.classList.toggle('mdmo-annotate--active', on)
}

/** 色点/粗细点选中态写 data-selected（CSS 据此画选中外圈）。 */
function syncSelection(): void {
  if (!bar) return
  for (const b of bar.querySelectorAll<HTMLButtonElement>('.mdmo-annotate-color')) {
    b.dataset.selected = String(Number(b.dataset.color) === colorIdx)
  }
  for (const b of bar.querySelectorAll<HTMLButtonElement>('.mdmo-annotate-width')) {
    b.dataset.selected = String(Number(b.dataset.width) === widthIdx)
  }
}

/** 画笔指针流：起笔建 path，move 中点二次平滑，抬笔收束。 */
function wireDrawing(): void {
  if (!layer) return
  const begin = (e: PointerEvent): void => {
    drawing = true
    const [x, y] = docPos(e)
    cur = document.createElementNS(SVG_NS, 'path')
    cur.setAttribute('class', 'mdmo-annotate-stroke')
    cur.setAttribute('stroke', COLORS[colorIdx])
    cur.setAttribute('stroke-width', String(WIDTHS[widthIdx]))
    cur.setAttribute('fill', 'none')
    cur.setAttribute('stroke-linecap', 'round')
    cur.setAttribute('stroke-linejoin', 'round')
    cur.setAttribute('d', `M ${x} ${y}`)
    prevX = x
    prevY = y
    svg!.appendChild(cur)
    // 捕获指针防出窗断笔；jsdom 无此 API，静默跳过
    try {
      layer!.setPointerCapture(e.pointerId)
    } catch { /* 环境不支持 */
    }
  }
  const move = (e: PointerEvent): void => {
    if (!drawing || !cur) return
    const [x, y] = docPos(e)
    // 中点二次平滑：以上一控制点弯向本次与上次的重点，圆头无折角
    cur.setAttribute('d', `${cur.getAttribute('d')} Q ${prevX} ${prevY} ${(prevX + x) / 2} ${(prevY + y) / 2}`)
    prevX = x
    prevY = y
  }
  const finish = (): void => {
    drawing = false
    cur = null
  }
  layer.addEventListener('pointerdown', begin)
  layer.addEventListener('pointermove', move)
  layer.addEventListener('pointerup', finish)
  layer.addEventListener('pointercancel', finish)
}

/** 一次性构建批注 DOM（FAB 入口 / 墨迹层 / 工具条）与 window/document 级监听。 */
function buildOnce(): void {
  if (root) return
  root = document.createElement('div')
  root.className = 'mdmo-annotate'
  fab = document.createElement('button')
  fab.type = 'button'
  fab.className = 'mdmo-annotate-fab'
  fab.setAttribute('aria-label', '批注')
  layer = document.createElement('div')
  layer.className = 'mdmo-annotate-layer'
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'mdmo-annotate-svg')
  bar = document.createElement('div')
  bar.className = 'mdmo-annotate-bar'
  const exit = document.createElement('button')
  exit.type = 'button'
  exit.className = 'mdmo-annotate-exit'
  exit.setAttribute('aria-label', '退出批注')
  exit.textContent = '退出'
  bar.appendChild(exit)
  // 色点 ×3 与粗细点 ×2（data-* 供样式与测试定位；aria-label 全中文）
  const COLOR_LABELS = ['红色', '琥珀色', '蓝色']
  const WIDTH_LABELS = ['细', '粗']
  COLORS.forEach((c, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'mdmo-annotate-color'
    b.dataset.color = String(i)
    b.setAttribute('aria-label', COLOR_LABELS[i])
    const dot = document.createElement('span')
    dot.style.background = c
    b.appendChild(dot)
    b.addEventListener('click', () => {
      colorIdx = i
      syncSelection()
    })
    bar!.appendChild(b)
  })
  WIDTHS.forEach((w, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'mdmo-annotate-width'
    b.dataset.width = String(i)
    b.setAttribute('aria-label', WIDTH_LABELS[i])
    b.addEventListener('click', () => {
      widthIdx = i
      syncSelection()
    })
    bar!.appendChild(b)
  })
  layer.appendChild(svg)
  root.append(fab, layer, bar)
  fab.addEventListener('click', () => setActive(true))
  exit.addEventListener('click', () => setActive(false))
  wireDrawing()
  // Esc 仅在激活态退出；监听挂 document 层——Chrome 整文档替换不换 document 对象，监听存活
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape' && root?.classList.contains('mdmo-annotate--active')) setActive(false)
  })
  window.addEventListener('resize', syncSize)
}

/**
 * 挂载批注层（幂等）：首调构建 DOM，之后每次调用把同一根节点摘下重挂到 host 并刷新尺寸。
 * 两宿主在每次渲染后调用（Chrome takeover 尾部 / VSCode render() 内）。
 */
export function mountAnnotate(host: ParentNode = document.body): HTMLElement {
  buildOnce()
  root!.remove()
  syncSize()
  host.appendChild(root!)
  return root!
}
