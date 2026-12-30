import { describe, it, expect, beforeEach } from 'vitest'
import { hydrateEcharts, mountChartFigure } from './echarts'
import { enhanceDiagrams, openEchartsLightbox } from './shell'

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
  it('sandboxHtml 模式：srcdoc 原样注入（自包含组装稿由宿主侧完成）', () => {
    makePre('{}')
    const html = '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="script-src \'unsafe-inline\' \'unsafe-eval\'"></head><body><div id="container"></div><script>/* echarts 内联 */</script></body></html>'
    hydrateEcharts(document.body, 'light', { sandboxUrl: 'https://cdn.example/assets/echarts/sandbox.html', sandboxHtml: html })
    const iframe = document.querySelector('figure.mdmo-echarts iframe')!
    expect(iframe.getAttribute('src')).toBeNull()
    expect(iframe.getAttribute('srcdoc')).toBe(html)
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts')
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

describe('echarts 灯箱', () => {
  beforeEach(() => { document.body.innerHTML = '' }) // 自含 DOM，不依赖上一组残留
  function setupFig(): HTMLElement {
    const pre = makePre('{"a":1}', 240)
    hydrateEcharts(document.body, 'dark', ASSETS)
    return document.querySelector('figure.mdmo-echarts')!
  }
  it('无 opts 不碰 echarts figure（mermaid 分支行为零变化）；带 opts 包 wrap+按钮', () => {
    const fig = setupFig()
    enhanceDiagrams(document.body)
    expect(fig.closest('.mdmo-diagram-wrap')).toBeNull()
    enhanceDiagrams(document.body, { echarts: { sandboxUrl: ASSETS.sandboxUrl, theme: 'dark' } })
    expect(fig.closest('.mdmo-diagram-wrap')).toBeTruthy()
    expect(fig.parentElement!.querySelector('.mdmo-diagram__btn')).toBeTruthy()
  })
  it('按钮点击开灯箱：mdmo-lightbox 出现且内含 sandbox iframe；Esc 关闭且 iframe 销毁', () => {
    setupFig()
    enhanceDiagrams(document.body, { echarts: { sandboxUrl: ASSETS.sandboxUrl, theme: 'dark' } })
    const btn = document.querySelector('.mdmo-diagram__btn') as HTMLButtonElement
    btn.click()
    const lb = document.querySelector('.mdmo-lightbox')!
    const iframe = lb.querySelector('iframe')!
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(document.querySelector('.mdmo-lightbox')).toBeNull()
    expect(iframe.isConnected).toBe(false)
  })
  it('灯箱 figure 定高 = min(86vh, max(height×1.4, 480px))——jsdom innerHeight 768 下 height=240 → 480px', () => {
    openEchartsLightbox({ source: '{}', height: 240, sandboxUrl: ASSETS.sandboxUrl, theme: 'light' })
    const lf = document.querySelector('.mdmo-lightbox figure.mdmo-echarts--lightbox')! as HTMLElement
    expect(lf.getAttribute('style')).toContain('480px')
    ;(document.querySelector('.mdmo-lightbox .mdmo-lightbox__close') as HTMLButtonElement).click()
    expect(document.querySelector('.mdmo-lightbox')).toBeNull()
  })
})
