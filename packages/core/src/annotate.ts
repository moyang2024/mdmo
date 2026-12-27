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
  layer.appendChild(svg)
  root.append(fab, layer, bar)
  fab.addEventListener('click', () => setActive(true))
  exit.addEventListener('click', () => setActive(false))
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
