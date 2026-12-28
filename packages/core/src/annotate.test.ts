import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { mountAnnotate } from './annotate'

// ResizeObserver 桩：jsdom 无此 API；捕获回调与观察目标，供「文档增高同步」与
// 「换宿主重挂后重新观察新 body」用例手动触发/断言。必须在首次 mountAnnotate（buildOnce）之前就位。
beforeAll(() => {
  class RO {
    cb: () => void
    constructor(fn: () => void) {
      this.cb = fn
      ;(globalThis as { __roCb?: () => void }).__roCb = fn
    }
    targets: Element[] = []
    observe(el: Element): void {
      this.targets.push(el)
      ;(globalThis as { __roTargets?: Element[] }).__roTargets = this.targets
    }
    disconnect(): void {
      this.targets = []
      ;(globalThis as { __roTargets?: Element[] }).__roTargets = this.targets
    }
    unobserve(): void {}
  }
  ;(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = RO
})

// 单例根节点跨用例存活（模块级引用）：先把撤销栈抽干回空，再清墨迹防泄漏，最后摘出文档
afterEach(() => {
  const r = mountAnnotate()
  const undo = r.querySelector('.mdmo-annotate-undo') as HTMLButtonElement | null
  while (undo && !undo.hasAttribute('disabled')) click(undo)
  r.querySelectorAll('path.mdmo-annotate-stroke').forEach(p => p.remove())
  r.classList.remove('mdmo-annotate--eraser')
  r.classList.remove('mdmo-annotate--active')
  r.remove()
})

function click(el: Element): void { el.dispatchEvent(new MouseEvent('click', { bubbles: true })) }
function pressEsc(): void { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) }
function pressShiftX(mods: { ctrl?: boolean; alt?: boolean; meta?: boolean } = {}): void {
  document.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'X', shiftKey: true, ctrlKey: mods.ctrl ?? false, altKey: mods.alt ?? false, metaKey: mods.meta ?? false,
  }))
}

describe('挂载幂等', () => {
  it('首挂返回 mdmo-annotate 根，全文档唯一', () => {
    const root = mountAnnotate()
    expect(root.className).toBe('mdmo-annotate')
    expect(document.querySelectorAll('.mdmo-annotate')).toHaveLength(1)
    expect(root.querySelector('.mdmo-annotate-fab')).toBeTruthy()
    expect(root.querySelector('.mdmo-annotate-layer svg')).toBeTruthy()
    expect(root.querySelector('.mdmo-annotate-bar')).toBeTruthy()
  })
  it('重复 mount 返回同一节点且不产生第二实例', () => {
    const a = mountAnnotate(); const b = mountAnnotate()
    expect(b).toBe(a)
    expect(document.querySelectorAll('.mdmo-annotate')).toHaveLength(1)
  })
  it('换宿主重挂：节点跟到新宿主且 SVG 尺寸同步文档', () => {
    const root = mountAnnotate()
    const newBody = document.createElement('body')
    document.documentElement.replaceChild(newBody, document.body)
    Object.defineProperty(document.documentElement, 'scrollWidth', { configurable: true, value: 1234 })
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 5678 })
    mountAnnotate()
    expect(root.parentElement).toBe(newBody)
    const svg = newBody.querySelector('.mdmo-annotate-svg')!
    expect(svg.getAttribute('viewBox')).toBe('0 0 1234 5678')
  })
})

describe('模式切换', () => {
  it('点 FAB 进入激活态', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    expect(root.classList.contains('mdmo-annotate--active')).toBe(true)
  })
  it('Esc 退出回 idle', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    expect(root.classList.contains('mdmo-annotate--active')).toBe(true) // 先证进入，退出断言才有效
    pressEsc()
    expect(root.classList.contains('mdmo-annotate--active')).toBe(false)
  })
  it('「退出」按钮同效', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    expect(root.classList.contains('mdmo-annotate--active')).toBe(true)
    click(root.querySelector('.mdmo-annotate-exit')!)
    expect(root.classList.contains('mdmo-annotate--active')).toBe(false)
  })
})

function pointer(type: string, x: number, y: number): MouseEvent {
  return new MouseEvent(type, { bubbles: true, clientX: x, clientY: y })
}

describe('画笔绘制', () => {
  it('一次按下-移动-抬起产生一条默认红/3px 圆头路径', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    const layer = root.querySelector('.mdmo-annotate-layer')!
    layer.dispatchEvent(pointer('pointerdown', 10, 10))
    layer.dispatchEvent(pointer('pointermove', 40, 30))
    layer.dispatchEvent(pointer('pointermove', 80, 60))
    layer.dispatchEvent(pointer('pointerup', 80, 60))
    const p = root.querySelectorAll('path.mdmo-annotate-stroke')
    expect(p).toHaveLength(1)
    expect(p[0].getAttribute('stroke')).toBe('#E5484D')
    expect(p[0].getAttribute('stroke-width')).toBe('3')
    expect(p[0].getAttribute('fill')).toBe('none')
    expect(p[0].getAttribute('d')!.startsWith('M 10 10')).toBe(true)
  })
  it('选第二色第二粗细后新笔跟随所选', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    click([...root.querySelectorAll('.mdmo-annotate-color')][1]!)
    click([...root.querySelectorAll('.mdmo-annotate-width')][1]!)
    const layer = root.querySelector('.mdmo-annotate-layer')!
    layer.dispatchEvent(pointer('pointerdown', 0, 0))
    layer.dispatchEvent(pointer('pointerup', 5, 5))
    const p = root.querySelector('path.mdmo-annotate-stroke')!
    expect(p.getAttribute('stroke')).toBe('#F0B429')
    expect(p.getAttribute('stroke-width')).toBe('6')
  })
  it('坐标加滚动补偿（scrollX/Y=100/200 时按文档坐标落笔）', () => {
    Object.defineProperty(window, 'scrollX', { configurable: true, value: 100 })
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 200 })
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    const layer = root.querySelector('.mdmo-annotate-layer')!
    layer.dispatchEvent(pointer('pointerdown', 10, 10))
    layer.dispatchEvent(pointer('pointerup', 10, 10))
    expect(root.querySelector('path.mdmo-annotate-stroke')!.getAttribute('d')).toContain('110 210')
  })
  it('pen 态不含 eraser 态 class（pointer-events 契约，见 Review Focus 3）', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    expect(root.classList.contains('mdmo-annotate--eraser')).toBe(false)
  })
})

// 公共 helper：进激活态并画 n 笔（(10,y)→(50,y) 平行线，y=10+i*30）；
// 若单例残留橡皮态（上一用例切过），先点橡皮按钮切回 pen
function drawStrokes(root: HTMLElement, n: number): void {
  if (root.classList.contains('mdmo-annotate--eraser')) click(root.querySelector('.mdmo-annotate-tool')!)
  const layer = root.querySelector('.mdmo-annotate-layer')!
  for (let i = 0; i < n; i++) {
    const y = 10 + i * 30
    layer.dispatchEvent(pointer('pointerdown', 10, y))
    layer.dispatchEvent(pointer('pointermove', 50, y))
    layer.dispatchEvent(pointer('pointerup', 50, y))
  }
}

// jsdom 的 elementFromPoint 可能未实现（spyOn 会抛）：直接赋值 stub，用后恢复
function stubHit(el: Element | null): () => void {
  const orig = document.elementFromPoint
  document.elementFromPoint = () => el
  return () => { document.elementFromPoint = orig }
}

describe('橡皮与撤销', () => {
  it('橡皮态下按下命中处删除整条', () => {
    const root = mountAnnotate()
    drawStrokes(root, 2)
    click(root.querySelector('.mdmo-annotate-tool')!)
    expect(root.classList.contains('mdmo-annotate--eraser')).toBe(true) // 先证进入橡皮态
    const restore = stubHit(root.querySelectorAll('path.mdmo-annotate-stroke')[0]!)
    try {
      root.querySelector('.mdmo-annotate-layer')!.dispatchEvent(pointer('pointerdown', 20, 20))
    } finally { restore() }
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(1)
  })
  it('撤销恢复被擦的笔', () => {
    const root = mountAnnotate()
    drawStrokes(root, 2)
    click(root.querySelector('.mdmo-annotate-tool')!)
    const restore = stubHit(root.querySelectorAll('path.mdmo-annotate-stroke')[0]!)
    try {
      root.querySelector('.mdmo-annotate-layer')!.dispatchEvent(pointer('pointerdown', 20, 20))
    } finally { restore() }
    click(root.querySelector('.mdmo-annotate-undo')!)
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(2)
  })
  it('清空全删，一次撤销全恢复', () => {
    const root = mountAnnotate()
    drawStrokes(root, 3)
    click(root.querySelector('.mdmo-annotate-clear')!)
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(0)
    click(root.querySelector('.mdmo-annotate-undo')!)
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(3)
  })
  it('撤销按钮 disabled 跟随栈空', () => {
    const root = mountAnnotate()
    const undo = root.querySelector('.mdmo-annotate-undo')! as HTMLButtonElement
    expect(undo.hasAttribute('disabled')).toBe(true)
    drawStrokes(root, 1)
    expect(undo.hasAttribute('disabled')).toBe(false)
    click(undo)
    expect(undo.hasAttribute('disabled')).toBe(true)
  })
  it('空栈撤销无操作不抛', () => {
    const root = mountAnnotate()
    expect(() => click(root.querySelector('.mdmo-annotate-undo')!)).not.toThrow()
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(0)
  })
})

describe('终审修复', () => {
  it('文档增高（异步水合/图片加载）后覆盖层尺寸跟随（ResizeObserver）', () => {
    const root = mountAnnotate()
    const roCb = (globalThis as { __roCb?: () => void }).__roCb
    expect(roCb).toBeTruthy() // buildOnce 已装配观察器
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 9000 })
    roCb!()
    expect(root.querySelector('.mdmo-annotate-svg')!.getAttribute('viewBox')).toContain('9000')
  })
  it('换宿主重挂后重新观察新 body（Chrome 整文档替换场景，终审 I-1）', () => {
    const root = mountAnnotate()
    const newBody = document.createElement('body')
    document.documentElement.replaceChild(newBody, document.body)
    mountAnnotate() // 重挂：必须 disconnect 旧目标并重新观察当前 body
    const targets = (globalThis as { __roTargets?: Element[] }).__roTargets ?? []
    expect(targets).toContain(newBody)
    expect(root.parentElement).toBe(newBody)
  })
  it('无障碍：所有按钮均有非空 title（spec 交互规格）', () => {
    const root = mountAnnotate()
    const buttons = [...root.querySelectorAll('button')]
    expect(buttons.length).toBeGreaterThanOrEqual(8)
    for (const b of buttons) {
      expect(b.getAttribute('title'), `button.${b.className} 缺 title`).toBeTruthy()
    }
  })
})

// 模拟灯箱开关（shell.ts 每次开关新建/移除 .mdmo-lightbox，body 直挂）
async function openLightbox(): Promise<HTMLDivElement> {
  const overlay = document.createElement('div')
  overlay.className = 'mdmo-lightbox'
  document.body.appendChild(overlay)
  await new Promise(r => setTimeout(r, 0)) // MutationObserver 微任务送达
  return overlay
}
async function closeLightbox(overlay: HTMLElement): Promise<void> {
  overlay.remove()
  await new Promise(r => setTimeout(r, 0))
}

describe('灯箱墨迹会话（spec 决策 14：灯箱内所画，关灯箱即清）', () => {
  it('灯箱前画的墨保留，灯箱里画的关灯箱即清，撤销栈不残留幽灵动作', async () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    drawStrokes(root, 2) // 灯箱前：A、B
    const overlay = await openLightbox()
    drawStrokes(root, 1) // 灯箱里：C
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(3)
    await closeLightbox(overlay)
    const left = root.querySelectorAll('path.mdmo-annotate-stroke')
    expect(left).toHaveLength(2) // C 已清
    click(root.querySelector('.mdmo-annotate-undo')!) // 只能动灯箱前的动作
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(1)
    click(root.querySelector('.mdmo-annotate-undo')!)
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(0)
    click(root.querySelector('.mdmo-annotate-undo')!) // 栈已空，C 永不复活
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(0)
  })
  it('批注激活时 Esc 只退批注，灯箱保留；再按才关灯箱', async () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    const overlay = await openLightbox()
    // 模拟 shell 的灯箱 Esc（document 捕获，注册晚于批注监听器）
    let closed = false
    const lbClose = (): void => { closed = true; overlay.remove() }
    document.addEventListener('keydown', lbClose, true)
    try {
      expect(root.classList.contains('mdmo-annotate--active')).toBe(true)
      pressEsc()
      expect(root.classList.contains('mdmo-annotate--active')).toBe(false)
      expect(closed).toBe(false) // 第一次 Esc 不关灯箱
      expect(overlay.isConnected).toBe(true)
      pressEsc()
      expect(closed).toBe(true) // 第二次才关
    } finally {
      document.removeEventListener('keydown', lbClose, true)
    }
  })
  it('重挂后状态重同步：灯箱被宿主重渲染销毁时会话墨随之清（chrome 整文档替换场景）', async () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    drawStrokes(root, 2)
    const overlay = await openLightbox()
    drawStrokes(root, 1)
    // 模拟宿主整文档替换：灯箱与文档一起没了（只留根节点重挂）
    overlay.remove()
    const newBody = document.createElement('body')
    document.documentElement.replaceChild(newBody, document.body)
    mountAnnotate()
    await new Promise(r => setTimeout(r, 0))
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(2) // 灯箱会话墨 C 已清
  })
  it('退出批注后会话墨保留且带标记，关灯箱才清（用户实测反馈：退出≠清空）', async () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    drawStrokes(root, 2) // 灯箱前 A、B：无 data-lb
    const overlay = await openLightbox()
    drawStrokes(root, 1) // 灯箱里 C：data-lb=1
    const strokes = root.querySelectorAll('path.mdmo-annotate-stroke')
    expect(strokes[2]!.getAttribute('data-lb')).toBe('1')
    expect(strokes[0]!.hasAttribute('data-lb')).toBe(false)
    expect(root.classList.contains('mdmo-annotate--lb-open')).toBe(true)
    pressEsc() // 退出批注：会话墨必须保留（视觉可见性由 CSS/CDP 钉）
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(3)
    expect(strokes[2]!.isConnected).toBe(true)
    await closeLightbox(overlay) // 关灯箱才清
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(2)
    expect(root.classList.contains('mdmo-annotate--lb-open')).toBe(false)
  })
})

describe('快捷键 Shift+X 开关批注（spec 决策 15）', () => {
  it('Shift+X 进入，再按退出（与 FAB 等效）', () => {
    const root = mountAnnotate()
    pressShiftX()
    expect(root.classList.contains('mdmo-annotate--active')).toBe(true)
    pressShiftX()
    expect(root.classList.contains('mdmo-annotate--active')).toBe(false)
  })
  it('带 Ctrl/Alt/Meta 修饰键时不触发', () => {
    const root = mountAnnotate()
    pressShiftX({ ctrl: true })
    pressShiftX({ alt: true })
    pressShiftX({ meta: true })
    expect(root.classList.contains('mdmo-annotate--active')).toBe(false)
  })
  it('小写 x + shiftKey 也触发（键盘布局差异兜底）', () => {
    const root = mountAnnotate()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', shiftKey: true }))
    expect(root.classList.contains('mdmo-annotate--active')).toBe(true)
  })
  it('光标在输入框时不触发', () => {
    const root = mountAnnotate()
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'X', shiftKey: true, bubbles: true }))
    expect(root.classList.contains('mdmo-annotate--active')).toBe(false)
    input.remove()
  })
})
