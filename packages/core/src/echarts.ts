// echarts 父页水合：Task 2 渲染管线只产出占位 <pre class="echarts" data-height>（见 highlight.ts
// fence 分流），宿主把 DOM 插入页面后调用 hydrateEcharts，把每个占位同步替换为定高 figure +
// 沙箱 iframe。图源脚本在 MV3 声明沙箱页（不透明源）里求值，父页只走 postMessage 协议：
//   父→iframe  { type: 'mdmo-echarts-init', source, theme, tokens }   （iframe load 后发送）
//   iframe→父  { type: 'mdmo-echarts-rendered' } | { type: 'mdmo-echarts-error', message }
// 单图失败隔离：任何一图的挂载异常或渲染报错都只落自己的错误面板，hydrateEcharts 同步、永不 throw。

import { echartsThemeTokens } from './palette'

/** 沙箱资产定位。sandboxUrl 两种宿主都传：Chrome 作 iframe src；VSCode 仅作日志/URL 基准，
 * 真正文档走 sandboxHtml——VSCode webview 资源加载器拒绝 iframe 主文档加载 .html
 * （ERR_CONNECTION_CLOSED），且不透明源里 service worker 被禁、外部脚本静默挂死，
 * 故 VSCode 传入的 sandboxHtml 必须是**自包含组装稿**（echarts/sandbox-main 全内联、
 * meta CSP 收紧为 inline+eval、零网络引用），core 原样注入 srcdoc。 */
export interface EchartsAssets {
  sandboxUrl: string
  sandboxHtml?: string
}

/** figure 上挂图源与高度，Task 6 灯箱直接消费，避免再回查 DOM */
export interface EchartsFigure extends HTMLElement {
  __mdmoSource?: string
  __mdmoHeight?: number
}

/** iframe→父 回传消息（协议形状与 echarts-sandbox-entry.ts 钉死一致，二选一） */
type ReportMessage = { type: 'mdmo-echarts-rendered' } | { type: 'mdmo-echarts-error'; message: string }

/** 高度合同与 Task 2 同一套：缺省 360、clamp [80,4000]（父页兜底，防宿主旁路渲染管线） */
const DEFAULT_HEIGHT = 360
const MIN_HEIGHT = 80
const MAX_HEIGHT = 4000
/** 渲染超时：沙箱崩溃 / 消息丢失时不让 spinner 永转 */
const RENDER_TIMEOUT_MS = 15000

function clampHeight(raw: string | null): number {
  const n = Number.parseInt(raw ?? '', 10)
  if (!Number.isFinite(n)) return DEFAULT_HEIGHT
  return Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, n))
}

/** 错误面板：消息 div + 可折叠源码（details 默认收起，不喧宾夺主） */
function buildErrorPanel(message: string, source: string): HTMLElement {
  const panel = document.createElement('div')
  panel.className = 'mdmo-echarts__error'
  const msg = document.createElement('div')
  msg.textContent = message
  const details = document.createElement('details')
  const summary = document.createElement('summary')
  summary.textContent = '源码'
  const pre = document.createElement('pre')
  pre.textContent = source
  details.append(summary, pre)
  panel.append(msg, details)
  return panel
}

/**
 * 单图状态机（内部导出仅供测试；hydrateEcharts 循环调用并接线 window listener）。
 * 自挂 window message 监听并在终态（rendered / error / 超时）自摘，cancelTimeout 即提前终态收尾。
 */
export function mountChartFigure(
  pre: HTMLElement,
  theme: 'light' | 'dark',
  assets: EchartsAssets,
): { figure: EchartsFigure; iframe: HTMLIFrameElement; handleEvent(ev: MessageEvent): void; cancelTimeout(): void } {
  const height = clampHeight(pre.getAttribute('data-height'))
  const source = pre.textContent ?? ''

  const figure = document.createElement('figure') as EchartsFigure
  figure.className = 'mdmo-echarts'
  figure.style.height = `${height}px`
  figure.setAttribute('data-src-height', pre.getAttribute('data-height') ?? String(DEFAULT_HEIGHT))
  figure.__mdmoSource = source
  figure.__mdmoHeight = height

  const loading = document.createElement('div')
  loading.className = 'mdmo-echarts__loading'

  const iframe = document.createElement('iframe')
  iframe.setAttribute('sandbox', 'allow-scripts')
  if (assets.sandboxHtml !== undefined) {
    // VSCode 通道：自包含组装稿原样 srcdoc（组装在宿主侧完成——内联脚本 + 收紧版 meta CSP）
    iframe.srcdoc = assets.sandboxHtml
  } else {
    iframe.src = assets.sandboxUrl
  }
  iframe.title = 'echarts 图表'

  figure.append(loading, iframe)
  pre.replaceWith(figure)

  let settled = false
  function settle(): void {
    if (settled) return
    settled = true
    clearTimeout(timeout)
    window.removeEventListener('message', handleEvent)
  }

  /** 终态失败：loading → 错误面板（超时与 error 同一归宿） */
  function fail(message: string): void {
    settle()
    loading.replaceWith(buildErrorPanel(message, source))
  }

  const timeout = setTimeout(() => fail('图表渲染超时'), RENDER_TIMEOUT_MS)

  function handleEvent(ev: MessageEvent): void {
    if (settled) return
    // 防伪造（别的窗口/手搓 postMessage）与防陈旧（figure 或 iframe 已被移出文档——
    // 单独摘走 iframe 也视为通道关闭，父页不再受理它的任何回传）
    if (ev.source !== iframe.contentWindow || !figure.isConnected || !iframe.isConnected) return
    const data = ev.data as ReportMessage | null
    if (!data || typeof data.type !== 'string') return
    if (data.type === 'mdmo-echarts-rendered') {
      settle()
      figure.classList.add('mdmo-echarts--ready')
      loading.remove()
    } else if (data.type === 'mdmo-echarts-error') {
      fail(typeof data.message === 'string' ? data.message : '图表渲染失败')
    }
  }
  window.addEventListener('message', handleEvent)

  // init 必须等 iframe load：沙箱页脚本就绪前发消息会丢（不透明源无缓冲重放）
  iframe.addEventListener('load', () => {
    iframe.contentWindow?.postMessage(
      { type: 'mdmo-echarts-init', source, theme, tokens: echartsThemeTokens(theme) },
      '*',
    )
  })

  return { figure, iframe, handleEvent, cancelTimeout: settle }
}

/** 同步水合 root 内全部 echarts 占位；单图任何异常都落自己的错误面板，整体永不 throw */
export function hydrateEcharts(root: ParentNode, theme: 'light' | 'dark', assets: EchartsAssets): void {
  // 静态快照：replaceWith 不会引入新 pre.echarts，遍历安全
  const placeholders = Array.from(root.querySelectorAll<HTMLElement>('pre.echarts'))
  for (const pre of placeholders) {
    try {
      mountChartFigure(pre, theme, assets)
    } catch (err) {
      // 兜底：挂载本身炸了（如极端 DOM 环境）也要给用户一个可读归宿，且不阻断其余图
      const source = pre.textContent ?? ''
      const figure = document.createElement('figure') as EchartsFigure
      figure.className = 'mdmo-echarts'
      figure.style.height = `${clampHeight(pre.getAttribute('data-height'))}px`
      figure.__mdmoSource = source
      figure.__mdmoHeight = clampHeight(pre.getAttribute('data-height'))
      figure.append(buildErrorPanel(err instanceof Error ? err.message : String(err), source))
      pre.replaceWith(figure)
    }
  }
}
