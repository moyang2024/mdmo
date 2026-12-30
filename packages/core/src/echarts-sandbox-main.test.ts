import { describe, it, expect, vi } from 'vitest'
import { buildDocumentShim, buildEchartsProxy, evaluateChartSource } from './echarts-sandbox-main'
import type { SandboxEcharts } from './echarts-sandbox-main'

function fakeEcharts() {
  const setOption = vi.fn(); const initedDom: unknown[] = []
  const real: SandboxEcharts = {
    init(dom?: unknown, _theme?: unknown, _opts?: unknown) {
      initedDom.push(dom)
      return { setOption, resize: () => {} }
    },
    registerTheme: () => {},
  }
  return { real, setOption, initedDom }
}

describe('buildDocumentShim', () => {
  it('查无此 id 返回本图容器（官网 getElementById("main") 形态）', () => {
    const container = document.createElement('div'); document.body.appendChild(container)
    const shim = buildDocumentShim(document, container)
    expect(shim.getElementById('main')).toBe(container)
    expect(shim.getElementById('nope-xyz')).toBe(container)
  })
  it('真 document 命中即透传；其余成员透传', () => {
    const anchor = document.createElement('a'); anchor.id = 'real-el'; document.body.appendChild(anchor)
    const shim = buildDocumentShim(document, document.body)
    expect(shim.getElementById('real-el')).toBe(anchor)
    expect(shim.createElement('span').tagName).toBe('SPAN')
  })
})

describe('buildEchartsProxy', () => {
  function fakeEcharts2() {
    const initCalls: Array<{ dom: unknown; theme: unknown; opts: unknown }> = []
    const real: SandboxEcharts = { init(dom?: unknown, theme?: unknown, opts?: unknown) { initCalls.push({ dom, theme, opts }); return { setOption: () => {}, resize: () => {} } } }
    return { real, initCalls }
  }
  it('缺省注入 theme/renderer/container；onInit 通知', () => {
    const { real, initCalls } = fakeEcharts2()
    const container = document.createElement('div')
    const onInit = vi.fn()
    const p = buildEchartsProxy(real, { renderer: 'canvas', theme: 'mdmo-light', container, onInit })
    const chart = p.init() // 裸调用：全部缺省
    expect(initCalls[0]).toEqual({ dom: container, theme: 'mdmo-light', opts: { renderer: 'canvas' } })
    expect(onInit).toHaveBeenCalledWith(container)
    expect(chart.setOption).toBeTypeOf('function')
  })
  it('作者显式参数优先（dom/theme/renderer 一律原样透传）', () => {
    const { real, initCalls } = fakeEcharts2()
    const dom = document.createElement('div')
    const p = buildEchartsProxy(real, { renderer: 'canvas', theme: 'mdmo-light', container: document.body, onInit: vi.fn() })
    p.init(dom, 'custom', { renderer: 'svg' })
    expect(initCalls[0]).toEqual({ dom, theme: 'custom', opts: { renderer: 'svg' } })
  })
  it('透传非 init 成员（registerTheme 直达真 echarts）', () => {
    const reg = vi.fn()
    const real = { init: () => ({ setOption: () => {}, resize: () => {} }), registerTheme: reg } as unknown as SandboxEcharts
    const p = buildEchartsProxy(real, { renderer: 'canvas', theme: 't', container: document.body, onInit: vi.fn() })
    p.registerTheme('x', {})
    expect(reg).toHaveBeenCalledWith('x', {})
  })
})

describe('evaluateChartSource 三档', () => {
  it('档③：纯 JSON → 求值后代 set', () => {
    const { real, setOption } = fakeEcharts()
    const r = evaluateChartSource('{"xAxis":{"type":"category"},"series":[{"type":"bar"}]}', buildEchartsProxy(real, { renderer: 'canvas', theme: 't', container: document.body, onInit: vi.fn() }), document.body)
    expect(r.ok).toBe(true); expect(setOption).toHaveBeenCalledTimes(1)
    expect(setOption.mock.calls[0][0]).toEqual({ xAxis: { type: 'category' }, series: [{ type: 'bar' }] })
  })
  it('档②：语句 + option 变量（含箭头函数 formatter）→ 代其 init+set', () => {
    const { real, setOption, initedDom } = fakeEcharts()
    const src = 'const data = [1,2,3]\nconst option = { tooltip: { formatter: p => p.name + ":" + p.value }, series: [{ data }] }'
    const r = evaluateChartSource(src, buildEchartsProxy(real, { renderer: 'canvas', theme: 't', container: document.body, onInit: vi.fn() }), document.body)
    expect(r.ok).toBe(true); expect(initedDom.length).toBe(1); expect(setOption).toHaveBeenCalledTimes(1)
    expect(typeof setOption.mock.calls[0][0].tooltip.formatter).toBe('function')
  })
  it('档①：官网旧版全脚本（getElementById("main") + init + setOption）→ 一次成功', () => {
    const { real, setOption, initedDom } = fakeEcharts()
    const container = document.createElement('div'); document.body.appendChild(container)
    const p = buildEchartsProxy(real, { renderer: 'canvas', theme: 't', container, onInit: vi.fn() })
    const src = 'const dom = document.getElementById("main")\nconst myChart = echarts.init(dom)\nmyChart.setOption({series:[]})'
    // 源码内的 `echarts`/`document` 标识符即 new Function 注入的参数名，实现在 evaluateChartSource 内接线
    const r = evaluateChartSource(src, p, container)
    expect(r.ok).toBe(true); expect(initedDom.length).toBe(1); expect(setOption).toHaveBeenCalledTimes(1)
  })
  it('throw → {ok:false} 且 error 含消息', () => {
    const { real } = fakeEcharts()
    const r = evaluateChartSource('throw new Error("boom")', buildEchartsProxy(real, { renderer: 'canvas', theme: 't', container: document.body, onInit: vi.fn() }), document.body)
    expect(r.ok).toBe(false); expect(r.error).toContain('boom')
  })
  it('空源码 → {ok:false} 空图源', () => {
    const { real } = fakeEcharts()
    const r = evaluateChartSource('   \n ', buildEchartsProxy(real, { renderer: 'canvas', theme: 't', container: document.body, onInit: vi.fn() }), document.body)
    expect(r.ok).toBe(false)
  })
})
