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

// 撤销栈：动作制（spec 决策 7——加笔/擦笔/清空均可撤销；无 redo）
type AnnotateAction =
  | { kind: 'add'; path: SVGPathElement }
  | { kind: 'erase'; path: SVGPathElement }
  | { kind: 'clear'; paths: SVGPathElement[] }
let undoStack: AnnotateAction[] = []
let undoBtn: HTMLButtonElement | null = null

/** 橡皮命中：命中点处整条笔画删除（笔画级橡皮，spec 决策 6）。 */
function eraseAt(e: PointerEvent): void {
  const el = document.elementFromPoint(e.clientX, e.clientY)
  const path = el instanceof Element ? el.closest('.mdmo-annotate-stroke') : null
  if (path && path.isConnected) {
    // closest('.mdmo-annotate-stroke') 已保证是笔画 path；不用 instanceof SVGPathElement
    // （jsdom 不实现该接口，instanceof 恒假——此处为跨环境兼容的唯一硬要求）
    undoStack.push({ kind: 'erase', path: path as SVGPathElement })
    path.remove()
    syncUndo()
  }
}

/** 撤销：弹栈逆操作（add→删、erase→回插、clear→整批回插）。 */
function undo(): void {
  const a = undoStack.pop()
  if (!a) return
  if (a.kind === 'add') a.path.remove()
  else if (a.kind === 'erase') svg?.appendChild(a.path)
  else for (const p of a.paths) svg?.appendChild(p)
  syncUndo()
}

/** 清空：删全部笔画，作为单个撤销动作（spec 决策 7）。 */
function clearAll(): void {
  // 类名选择器已限定笔画元素；querySelectorAll 泛型不识别类名，这里显式收窄
  const paths = [...(svg?.querySelectorAll('.mdmo-annotate-stroke') ?? [])] as SVGPathElement[]
  if (paths.length === 0) return
  for (const p of paths) p.remove()
  undoStack.push({ kind: 'clear', paths })
  syncUndo()
}

/** 撤销按钮 disabled 跟随栈空。 */
function syncUndo(): void {
  undoBtn?.toggleAttribute('disabled', undoStack.length === 0)
}

// ---- 灯箱墨迹会话（spec 决策 14：灯箱里画的，关灯箱即清，不留在文档上） ----
let lightboxOpen = false
let preLightboxStrokes: Set<Element> | null = null
let lightboxObserver: MutationObserver | null = null

/** 清除灯箱会话期间所画的笔画，并从撤销栈剔除引用它们的动作（防撤销复活幽灵墨迹）。 */
function purgeLightboxInk(): void {
  if (!svg || !preLightboxStrokes) return
  const doomed = new Set<Element>()
  for (const p of svg.querySelectorAll('.mdmo-annotate-stroke')) {
    if (!preLightboxStrokes.has(p)) doomed.add(p)
  }
  if (doomed.size === 0) return
  for (const p of doomed) p.remove()
  undoStack = undoStack.filter(a => {
    if (a.kind === 'add' || a.kind === 'erase') return !doomed.has(a.path)
    const kept = a.paths.filter(p => !doomed.has(p))
    if (kept.length === 0) return false
    a.paths = kept
    return true
  })
  syncUndo()
}

/** 灯箱开关状态同步（幂等）：开=快照现有墨迹+根节点挂 lb-open 类（墨迹层升到灯箱上、
 * 会话墨可见、灯箱前墨暂隐）；关=清会话墨+撤类。灯箱由 shell 每次开关新建/移除。 */
function syncLightboxState(): void {
  const open = !!document.body?.querySelector('.mdmo-lightbox')
  if (open && !lightboxOpen) {
    lightboxOpen = true
    preLightboxStrokes = new Set(svg?.querySelectorAll('.mdmo-annotate-stroke') ?? [])
    root?.classList.add('mdmo-annotate--lb-open')
  } else if (!open && lightboxOpen) {
    lightboxOpen = false
    purgeLightboxInk()
    preLightboxStrokes = null
    root?.classList.remove('mdmo-annotate--lb-open')
  }
}

/** 灯箱观察器：盯 body childList。必须随每次挂载重建——宿主整文档替换会换 body（同 RO 教训）。 */
function watchLightbox(): void {
  lightboxObserver?.disconnect()
  lightboxObserver = new MutationObserver(syncLightboxState)
  lightboxObserver.observe(document.body, { childList: true })
}

/** client 坐标 → 文档坐标（滚动补偿）。 */
function docPos(e: MouseEvent): [number, number] {
  return [e.clientX + window.scrollX, e.clientY + window.scrollY]
}

/** 覆盖层尺寸同步：width/height/viewBox 三处一致，坐标恒为文档 px；矮文档兜到视口高
 * （灯箱批注时覆盖层必须盖满整屏，否则底部成画笔死区）。 */
function syncSize(): void {
  if (!svg) return
  const w = document.documentElement.scrollWidth
  const h = Math.max(document.documentElement.scrollHeight, innerHeight)
  svg.setAttribute('width', String(w))
  svg.setAttribute('height', String(h))
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
}

/** 文档尺寸观察：mermaid/图片异步水合会在挂载之后增高文档，只靠 window resize 会留死区
 * （终审 I-1）。ResizeObserver 盯 html/body，增高即同步；环境缺失则退化为仅 window resize。
 * Chrome 整文档替换会换掉 body：观察器必须随每次挂载重新观察当前 body（hook 在 mountAnnotate）。 */
let resizeObserver: ResizeObserver | null = null
function watchDocumentResize(): void {
  if (typeof ResizeObserver === 'undefined') return
  if (!resizeObserver) resizeObserver = new ResizeObserver(() => syncSize())
  resizeObserver.disconnect()
  resizeObserver.observe(document.documentElement)
  resizeObserver.observe(document.body)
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

/** 指针流：橡皮态=按住途经即擦；画笔态=起笔建 path，move 中点二次平滑，抬笔入撤销栈。 */
function wireDrawing(): void {
  if (!layer) return
  const eraserMode = (): boolean => root!.classList.contains('mdmo-annotate--eraser')
  const begin = (e: PointerEvent): void => {
    drawing = true
    if (eraserMode()) {
      eraseAt(e)
    } else {
      const [x, y] = docPos(e)
      cur = document.createElementNS(SVG_NS, 'path')
      cur.setAttribute('class', 'mdmo-annotate-stroke')
      if (lightboxOpen) cur.setAttribute('data-lb', '1') // 灯箱会话墨：关灯箱即清
      cur.setAttribute('stroke', COLORS[colorIdx])
      cur.setAttribute('stroke-width', String(WIDTHS[widthIdx]))
      cur.setAttribute('fill', 'none')
      cur.setAttribute('stroke-linecap', 'round')
      cur.setAttribute('stroke-linejoin', 'round')
      cur.setAttribute('d', `M ${x} ${y}`)
      prevX = x
      prevY = y
      svg!.appendChild(cur)
    }
    // 捕获指针防出窗断笔；jsdom 无此 API，静默跳过
    try {
      layer!.setPointerCapture(e.pointerId)
    } catch { /* 环境不支持 */
    }
  }
  const move = (e: PointerEvent): void => {
    if (!drawing) return
    if (eraserMode()) {
      eraseAt(e) // capture 重定向了 move 的 target，命中走 elementFromPoint（Review Focus 2）
      return
    }
    if (!cur) return
    const [x, y] = docPos(e)
    // 中点二次平滑：以上一控制点弯向本次与上次的重点，圆头无折角
    cur.setAttribute('d', `${cur.getAttribute('d')} Q ${prevX} ${prevY} ${(prevX + x) / 2} ${(prevY + y) / 2}`)
    prevX = x
    prevY = y
  }
  const finish = (): void => {
    if (drawing && cur) {
      undoStack.push({ kind: 'add', path: cur })
      syncUndo()
    }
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
  fab.title = '批注'
  fab.textContent = '✎'
  layer = document.createElement('div')
  layer.className = 'mdmo-annotate-layer'
  svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('class', 'mdmo-annotate-svg')
  bar = document.createElement('div')
  bar.className = 'mdmo-annotate-bar'
  // 工具条：色点 ×3、粗细点 ×2、橡皮、撤销、清空、退出（aria-label 全中文）
  const COLOR_LABELS = ['红色', '琥珀色', '蓝色']
  const WIDTH_LABELS = ['细', '粗']
  COLORS.forEach((c, i) => {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'mdmo-annotate-color'
    b.dataset.color = String(i)
    b.setAttribute('aria-label', COLOR_LABELS[i])
    b.title = COLOR_LABELS[i]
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
    b.title = WIDTH_LABELS[i]
    b.addEventListener('click', () => {
      widthIdx = i
      syncSelection()
    })
    bar!.appendChild(b)
  })
  const tool = document.createElement('button')
  tool.type = 'button'
  tool.className = 'mdmo-annotate-tool'
  tool.setAttribute('aria-label', '橡皮')
  tool.title = '橡皮'
  tool.textContent = '橡皮'
  tool.dataset.active = 'false'
  tool.addEventListener('click', () => {
    const on = root!.classList.toggle('mdmo-annotate--eraser')
    tool.dataset.active = String(on)
  })
  bar.appendChild(tool)
  undoBtn = document.createElement('button')
  undoBtn.type = 'button'
  undoBtn.className = 'mdmo-annotate-undo'
  undoBtn.setAttribute('aria-label', '撤销')
  undoBtn.title = '撤销'
  undoBtn.textContent = '撤销'
  undoBtn.addEventListener('click', () => undo())
  bar.appendChild(undoBtn)
  const clearBtn = document.createElement('button')
  clearBtn.type = 'button'
  clearBtn.className = 'mdmo-annotate-clear'
  clearBtn.setAttribute('aria-label', '清空')
  clearBtn.title = '清空'
  clearBtn.textContent = '清空'
  clearBtn.addEventListener('click', () => clearAll())
  bar.appendChild(clearBtn)
  const exit = document.createElement('button')
  exit.type = 'button'
  exit.className = 'mdmo-annotate-exit'
  exit.setAttribute('aria-label', '退出批注')
  exit.title = '退出批注'
  exit.textContent = '退出'
  bar.appendChild(exit)
  layer.appendChild(svg)
  root.append(fab, layer, bar)
  fab.addEventListener('click', () => setActive(true))
  exit.addEventListener('click', () => setActive(false))
  syncSelection()
  syncUndo()
  wireDrawing()
  // Esc 仅在激活态退出；监听挂 document 捕获阶段（灯箱的关灯箱 Esc 同为捕获但注册更晚）——
  // 激活时 stopImmediatePropagation 保证「先退批注，再按 Esc 才关灯箱」。
  // Chrome 整文档替换不换 document 对象，监听存活
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape' && root?.classList.contains('mdmo-annotate--active')) {
      setActive(false)
      e.stopImmediatePropagation()
    }
  }, true)
  // Shift+X 开/关批注（spec 决策 15）：页面级快捷键，两宿主一致。守卫：按住其他修饰键、
  // 或焦点在输入框/可编辑区时不触发；小写 x 兜底键盘布局差异
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (!e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key !== 'x' && e.key !== 'X') return
    const t = e.target
    if (t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
    setActive(!root?.classList.contains('mdmo-annotate--active'))
  }, true)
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
  watchDocumentResize() // 重挂即重新观察当前 body（宿主重渲染会换 body，旧目标已死）
  host.appendChild(root!)
  watchLightbox() // 灯箱观察器同样随挂载重建
  syncLightboxState() // 重挂后重同步：灯箱若已随宿主重渲染销毁，会话墨即清
  return root!
}
