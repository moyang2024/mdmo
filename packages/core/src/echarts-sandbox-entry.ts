/**
 * echarts 沙箱 IIFE 入口：与 sandbox.html 模板 + UMD echarts.min.js 组成
 * 沙箱资产三元组，在 MV3 声明沙箱页（不透明源、无扩展 API、CSP 只放本地
 * 脚本 + eval）里运行。职责只有一条消息回路：
 *   收父页 init（图源 + 主题 token）→ registerTheme 双保险（spec 决策 14）
 *   → 三档求值 → rendered / error 回传父页。
 * 失败一律如实回 error（含「脚本已渲染但 throw」情形，显示层不做特判）；
 * window resize 只对成功的图挂（Task 5 的 iframe 宽随父容器，内部自动跟随）。
 */
import { buildDocumentShim, buildEchartsProxy, evaluateChartSource } from './echarts-sandbox-main'
import type { SandboxEcharts } from './echarts-sandbox-main'
import type { EchartsThemeTokens } from './palette'

/** 父→iframe init 消息（postMessage 协议形状钉死，Task 5/6 消费） */
interface InitMessage {
  type: 'mdmo-echarts-init'
  source: string
  theme: 'light' | 'dark'
  tokens: EchartsThemeTokens
}

/** iframe→父 回传消息（与 init 同一协议，形状二选一） */
type ReportMessage = { type: 'mdmo-echarts-rendered' } | { type: 'mdmo-echarts-error'; message: string }

/** UMD 全局 echarts：SandboxEcharts 形状 + 沙箱入口自用的库级成员（resize 跟随用） */
type UmdEcharts = SandboxEcharts & {
  getInstanceByDom(dom: unknown): { resize(): void } | undefined
}

/** tokens → echarts 主题对象：12 槽色板/底色/全局文字 + 四类轴的轴线/刻度/分割线/标签 */
function tokensToTheme(t: EchartsThemeTokens): Record<string, unknown> {
  const axes = {
    axisLine: { lineStyle: { color: t.line } },
    axisTick: { lineStyle: { color: t.line } },
    splitLine: { lineStyle: { color: t.splitLine } },
    // echarts 6 内建暗灰默认（axisLabel neutral70 等）在暗底 #141413 上对比不足，缺省层落 ink（作者显式色仍优先）
    axisLabel: { color: t.ink },
  }
  return {
    color: t.palette,
    backgroundColor: t.backgroundColor,
    textStyle: { color: t.ink, fontFamily: t.fontFamily, fontSize: t.fontSize },
    title: { textStyle: { color: t.ink } },
    legend: { textStyle: { color: t.ink } },
    categoryAxis: { ...axes },
    valueAxis: { ...axes },
    timeAxis: { ...axes },
    logAxis: { ...axes },
  }
}

function report(payload: ReportMessage): void {
  // 目标 origin '*'：沙箱是不透明源，父页 origin 无法预知；父页按消息形状校验
  window.parent.postMessage(payload, '*')
}

window.addEventListener('message', (ev: MessageEvent) => {
  const msg = ev.data as InitMessage | null
  if (!msg || msg.type !== 'mdmo-echarts-init') return

  const container = document.getElementById('container')
  if (!container) {
    report({ type: 'mdmo-echarts-error', message: '沙箱模板缺 #container 容器' })
    return
  }
  const echarts = (window as unknown as { echarts?: UmdEcharts }).echarts
  if (!echarts) {
    report({ type: 'mdmo-echarts-error', message: 'echarts 未加载：沙箱资产三元组不完整' })
    return
  }

  try {
    const theme = tokensToTheme(msg.tokens)
    // 双保险（决策 14）：'default' 兜作者手写缺省主题名，'mdmo' 兜 proxy 注入缺省——
    // 都在任何求值之前注册完成
    echarts.registerTheme('default', theme)
    echarts.registerTheme('mdmo', theme)

    let chartDom: unknown = null
    const proxy = buildEchartsProxy(echarts, {
      renderer: 'canvas',
      theme: 'mdmo',
      container,
      onInit(dom) {
        chartDom = dom
      },
    })
    const result = evaluateChartSource(msg.source, proxy, container)
    if (result.ok) {
      // 只对成功的图挂 resize：onInit 记下的 dom 覆盖三档（含档① 脚本自管 init）
      window.addEventListener('resize', () => {
        echarts.getInstanceByDom(chartDom ?? container)?.resize()
      })
      report({ type: 'mdmo-echarts-rendered' })
    } else {
      report({ type: 'mdmo-echarts-error', message: result.error ?? '未知错误' })
    }
  } catch (err) {
    // registerTheme 等基础设施异常也走同一错误通道（反目标：失败静默）
    report({ type: 'mdmo-echarts-error', message: err instanceof Error ? err.message : String(err) })
  }
})
