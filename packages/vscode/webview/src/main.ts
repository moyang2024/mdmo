/**
 * VSCode webview 前端：渲染全在此进行，与 Chrome 共享 @mdmo/core（两端一致性的保证）。
 *
 * 固定流程（Global Constraints 逐字）：
 *   启动 post ready → 收 update → renderMarkdown（占位符闭包收集资产绝对路径）
 *   → 写入 DOM（#root innerHTML）→ hydrateMermaid(root, theme) → applyTheme
 *   → 有占位符则 post assets → 收 assetsResolved 按下标补 img.src
 *
 * 两阶段资产解析：webview 的 CSP 禁止 file:// 直载图片，第一遍渲染先以
 * __mdmo_asset_<n>__ 占位 src，postMessage 上报绝对 file:// 路径，宿主 asWebviewUri
 * 换成可加载的资源 URI 回包，按下标回填 img.src。
 *
 * 点击委托：a[data-mdmo-href]（core 渲染时打的原始 ref 标记）→ new URL(ref, baseUrl)
 * 绝对化 → .md/.markdown 结尾 → openMd；http/https → openExternal；均 preventDefault。
 * webview 里指向自身的默认导航必须拦下——导航走 = 整个前端被销毁。
 */
import { renderMarkdown, hydrateMermaid, hydrateEcharts, applyTheme, createTocPanel, enhanceCodeBlocks, enhanceDiagrams, mountAnnotate } from '@mdmo/core'
import type { HostToWebview, WebviewToHost } from '../../src/protocol'

const echartsSandboxUrl = new URL('echarts/sandbox.html', import.meta.url).toString()

// webview 内全局函数（VSCode 注入），TS 需 declare
declare function acquireVsCodeApi(): { postMessage(msg: unknown): void }

const vscode = acquireVsCodeApi()

const rootEl = document.getElementById('root')
if (!rootEl) throw new Error('mdmo webview 缺少 #root 容器')
const root: HTMLElement = rootEl

// 占位符形如 __mdmo_asset_0__（`_` 无需转义）；整串锚定，杜绝「资产名混入」误匹配
const ASSET_PLACEHOLDER_RE = /^__mdmo_asset_(\d+)__$/
// 与 core markdown.ts 的 MD_LINK_RE 同款（大小写敏感，保持两端判定一致）
const MD_PATH_RE = /\.(?:md|markdown)$/
const HTTP_URL_RE = /^https?:\/\//i

let currentBaseUrl = ''    // 最近一次 update 的 baseUrl：点击委托的绝对化基准
let pendingAssetCount = 0  // 最近一次上报的 ref 数：assetsResolved 长度不符即陈旧回包，丢弃

function post(msg: WebviewToHost): void {
  vscode.postMessage(msg)
}

// file:///E:/a/b.md → E:/a/b.md：openMd 按协议上报文件系统绝对路径（宿主侧 Uri.file 直收）；
// 百分号解码 + Windows 盘符去前导斜杠。
// decodeURIComponent 对病态百分号编码（如 %2.md，WHATWG URL 不校验 % 后须十六进制）会抛
// URIError：解码失败回退原始 pathname 保派发不中断（与其他路径同样守「绝不抛」）。
function fileUrlToFsPath(url: URL): string {
  let pathname: string
  try {
    pathname = decodeURIComponent(url.pathname)
  } catch {
    pathname = url.pathname
  }
  return /^\/[A-Za-z]:/.test(pathname) ? pathname.slice(1) : pathname
}

function showRenderError(e: unknown): void {
  root.textContent = ''
  const pre = document.createElement('pre')
  pre.textContent = e instanceof Error ? e.message : String(e)
  root.appendChild(pre)
}

function applyResolvedUris(uris: string[]): void {
  // 长度不符 = 上一轮渲染的陈旧回包（DOM 已换代），丢弃；等长陈旧回包只会造成
  // 一帧瞬态错位，随后本轮回包到达即被覆盖，最终态恒正确
  if (uris.length !== pendingAssetCount) return
  for (const img of root.querySelectorAll<HTMLImageElement>('img[src^="__mdmo_asset_"]')) {
    const m = ASSET_PLACEHOLDER_RE.exec(img.getAttribute('src') ?? '')
    if (!m) continue
    const idx = Number(m[1])
    if (idx >= 0 && idx < uris.length) {
      // setAttribute（函数式回填）：字符串模板 replace 才有 `$` 注入面，此处不存在
      img.setAttribute('src', uris[idx])
    }
  }
}

function render(msg: Extract<HostToWebview, { type: 'update' }>): void {
  currentBaseUrl = msg.baseUrl

  // 占位符闭包：渲染期收集资产绝对路径（refs 下标即占位符序号）
  const refs: string[] = []
  let html: string
  let toc: ReturnType<typeof renderMarkdown>['toc']
  try {
    ;({ html, toc } = renderMarkdown(msg.text, {
      baseUrl: msg.baseUrl,
      resolveAssetPath: (ref, baseUrl) => {
        let abs: string
        try {
          abs = new URL(ref, baseUrl).href
        } catch {
          return ref // 病态 ref 回退原样，不进映射（同 core safeUrl：渲染绝不抛）
        }
        // 协议约定 refs 是绝对 file:// 路径：远程/data 图不进映射（宿主 Uri.file 化不了，
        // 且 webview CSP img-src 也不放行远程图），src 保持可用的绝对 URL 原样
        if (!abs.startsWith('file://')) return abs
        refs.push(abs)
        return `__mdmo_asset_${refs.length - 1}__`
      },
    }))
  } catch (e) {
    showRenderError(e)
    return
  }

  root.innerHTML = html
  enhanceCodeBlocks(root)

  // mermaid 异步水合不阻塞后续（SVG 就绪即换占位），失败仅告警不白屏（同 chrome）
  const sandboxUrl = echartsSandboxUrl
  hydrateEcharts(root, msg.theme, { sandboxUrl })
  void hydrateMermaid(root, msg.theme)
    .catch((e: unknown) => console.warn('[mdmo] mermaid 水合失败', e))
    .finally(() => enhanceDiagrams(root, { echarts: { sandboxUrl, theme: msg.theme } }))

  // 每次渲染重建 TOC 面板（旧面板随文档内容作废）
  document.querySelector('.mdmo-toc')?.remove()
  document.body.appendChild(createTocPanel(toc))
  // 批注层幂等重挂：编辑重渲染/换主题不掉墨迹、不丢会话（spec 决策 10/12）
  mountAnnotate()

  applyTheme(document, msg.theme)

  // 两阶段资产解析第二阶段：有占位符才上报，宿主回 assetsResolved 按下标回填
  pendingAssetCount = refs.length
  if (refs.length > 0) post({ type: 'assets', refs })
}

window.addEventListener('message', (event: MessageEvent<unknown>) => {
  const msg = event.data as HostToWebview | null
  if (typeof msg !== 'object' || msg === null) return
  if (msg.type === 'update') {
    render(msg)
  } else if (msg.type === 'assetsResolved') {
    applyResolvedUris(msg.uris)
  }
})

// 点击委托挂 document（容器 innerHTML 重写不换 body，监听器全程有效）
document.addEventListener('click', (event: MouseEvent) => {
  const target = event.target instanceof Element ? event.target : null
  const anchor = target?.closest('a[data-mdmo-href]')
  if (!anchor) return
  event.preventDefault()
  let abs: URL
  try {
    abs = new URL(anchor.getAttribute('data-mdmo-href') ?? '', currentBaseUrl)
  } catch {
    return // 无法绝对化的 ref 不派发，但默认导航已拦下
  }
  if (MD_PATH_RE.test(abs.href)) {
    post({ type: 'openMd', path: fileUrlToFsPath(abs) })
  } else if (HTTP_URL_RE.test(abs.href)) {
    post({ type: 'openExternal', url: abs.href })
  }
})

post({ type: 'ready' })
