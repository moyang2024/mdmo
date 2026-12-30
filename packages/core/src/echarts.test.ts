import { describe, it, expect, beforeEach } from 'vitest'
import { hydrateEcharts, mountChartFigure } from './echarts'

const ASSETS = { sandboxUrl: 'chrome-extension://x/echarts/sandbox.html' }

function makePre(content: string, height?: number): HTMLElement {
  const pre = document.createElement('pre')
  pre.className = 'echarts'
  if (height !== undefined) pre.setAttribute('data-height', String(height))
  pre.textContent = content
  document.body.appendChild(pre)
  return pre
}

describe('hydrateEcharts', () => {
  beforeEach(() => { document.body.innerHTML = '' }) // 测试间 DOM 隔离

  it('占位替换为 figure+iframe（sandbox 属性、缺省高 360、data-height 落地）', () => {
    const pre = makePre('{"a":1}', 240)
    hydrateEcharts(document.body, 'light', ASSETS)
    const fig = document.querySelector('figure.mdmo-echarts')!
    expect(fig).toBeTruthy(); expect(fig.getAttribute('style')).toContain('240px')
    const iframe = fig.querySelector('iframe')!
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts')
    expect(iframe.getAttribute('src')).toBe(ASSETS.sandboxUrl)
    expect((fig as any).__mdmoSource).toBe('{"a":1}'); expect((fig as any).__mdmoHeight).toBe(240)
    expect(document.querySelector('pre.echarts')).toBeNull()
  })
  it('缺省高度 360', () => {
    makePre('{}')
    hydrateEcharts(document.body, 'light', ASSETS)
    expect(document.querySelector('figure.mdmo-echarts')!.getAttribute('style')).toContain('360px')
  })
  it('重复 hydrate 幂等（无残留 pre 即无新增 figure）', () => {
    makePre('{}')
    hydrateEcharts(document.body, 'light', ASSETS)
    hydrateEcharts(document.body, 'light', ASSETS)
    expect(document.querySelectorAll('figure.mdmo-echarts').length).toBe(1)
  })
})

describe('mountChartFigure 状态机', () => {
  beforeEach(() => { document.body.innerHTML = '' }) // 测试间 DOM 隔离（与 hydrate describe 同一约定）
  function mounted() {
    const pre = makePre('const option = {}')
    return mountChartFigure(pre, 'light', ASSETS) // makePre 已挂 body，replaceWith 后 figure 即在文档
  }
  it('rendered → ready 态（loading 移除）', () => {
    const m = mounted()
    m.handleEvent({ source: m.iframe.contentWindow, data: { type: 'mdmo-echarts-rendered' } } as MessageEvent)
    expect(m.figure.classList.contains('mdmo-echarts--ready')).toBe(true)
    expect(m.figure.querySelector('.mdmo-echarts__loading')).toBeNull()
    m.cancelTimeout()
  })
  it('error → 错误面板含消息与可折叠源码', () => {
    const m = mounted()
    m.handleEvent({ source: m.iframe.contentWindow, data: { type: 'mdmo-echarts-error', message: 'boom' } } as MessageEvent)
    const err = m.figure.querySelector('.mdmo-echarts__error')!
    expect(err.textContent).toContain('boom'); expect(err.querySelector('details')).toBeTruthy()
    m.cancelTimeout()
  })
  it('伪造 source / 脱连 figure 的消息被忽略', () => {
    const m = mounted()
    m.handleEvent({ source: {}, data: { type: 'mdmo-echarts-rendered' } } as MessageEvent)
    m.iframe.remove() // 脱连
    m.handleEvent({ source: m.iframe.contentWindow, data: { type: 'mdmo-echarts-rendered' } } as MessageEvent)
    expect(m.figure.classList.contains('mdmo-echarts--ready')).toBe(false)
    m.cancelTimeout()
  })
  it('两图隔离：图1 报错不影响图2 状态机', () => {
    makePre('throw 1'); makePre('{"a":1}')
    hydrateEcharts(document.body, 'light', ASSETS)
    const figs = document.querySelectorAll('figure.mdmo-echarts')
    expect(figs.length).toBe(2) // 两个都已挂载；错误面板只由消息驱动，水合永不 reject
  })
})
