/**
 * content script：对 file:// 的 .md/.markdown 页面接管渲染（主路线，spike 实测 ROUTE=INLINE）。
 *
 * 固定流程（Global Constraints 逐字）：
 *   fetchFile（SW 代取字节）→ decodeText → renderMarkdown(src, { baseUrl: location.href })
 *   → 整文档替换 → hydrateMermaid(document.body, theme) → createTocPanel(toc) 挂 body 末尾
 *   → mountAnnotate()（幂等单例重挂，墨迹跨重渲染保留）→ applyTheme(document, 'auto')
 * theme 由 matchMedia('prefers-color-scheme: dark') 判定 'light' | 'dark'。
 *
 * 失败路径（至少不白屏）：fetchFile 失败 / 回包形态异常 → console.warn 并降级为 DOM 文本
 * 接管（Chrome 对 .md 的内联显示是纯文本 <pre>，body.innerText 即原文）；连 DOM 文本都没有
 * 才显示错误页。渲染异常（core 约定不抛，兜底仍守）同样落错误页。
 *
 * 点击委托：无需拦截——内部 md 链接 href 已被 core 改写为绝对 file:// URL（data-mdmo-href
 * 仅是原始 ref 标记），浏览器默认导航 → 页面重载 → 本脚本再次接管。
 */
import { renderMarkdown, hydrateMermaid, hydrateEcharts, decodeText, applyTheme, createTocPanel, enhanceCodeBlocks, enhanceDiagrams, mountAnnotate } from '@mdmo/core'

// 消息协议（与 background.ts 逐字一致；Task 11 复用）
// bytes 字节级直传依赖 manifest 的 "message_serialization":"structured_clone"（偏差见任务报告）。
interface FetchFileRequest {
  type: 'fetchFile'
  url: string
}
type FetchFileResponse = { ok: true; bytes: ArrayBuffer } | { ok: false; error: string }

// 大小写不敏感（终审跟进 #1）：Windows 上 README.MD 常见，match pattern 只能枚举大小写，
// 这里对已注入页面再做一次 /i 兜底（覆盖 .Md/.mD 等混合大小写）
const MD_PATH_RE = /\.(?:md|markdown)$/i

const ESC: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ESC[c])
}

function isFetchFileResponse(v: unknown): v is FetchFileResponse {
  return typeof v === 'object' && v !== null && 'ok' in v && typeof (v as { ok: unknown }).ok === 'boolean'
}

/** SW 代取字节并按固定探测序解码（UTF BOM → UTF-8 strict → GB18030 回退）。 */
async function fetchSource(url: string): Promise<string> {
  const req: FetchFileRequest = { type: 'fetchFile', url }
  const resp: unknown = await chrome.runtime.sendMessage(req)
  if (!isFetchFileResponse(resp)) throw new Error('fetchFile 回包形态异常')
  if (!resp.ok) throw new Error(resp.error)
  // instanceof 判别兼做序列化模式哨兵：JSON 序列化会把 ArrayBuffer 退化成 {}（见 manifest 偏差）
  if (!(resp.bytes instanceof ArrayBuffer)) {
    throw new Error('fetchFile bytes 不是 ArrayBuffer（message_serialization 未生效？）')
  }
  return decodeText(new Uint8Array(resp.bytes))
}

/** 最终兜底：极简错误页（主题色已上，绝不白屏）。 */
function showErrorPage(title: string, message: string): void {
  document.documentElement.innerHTML =
    `<head><meta charset="utf-8"><meta name="color-scheme" content="light dark">` +
    `<title>${escapeHtml(title)}</title></head>` +
    `<body class="mdmo mdmo-error"><h1>mdmo 无法渲染此文件</h1><pre>${escapeHtml(message)}</pre></body>`
  applyTheme(document, 'auto')
}

// 主题模式（popup 主题开关写 chrome.storage.local，content 读取）：
//   auto = 跟随系统（matchMedia）；light/dark = 手动锁定
type ThemeMode = 'auto' | 'light' | 'dark'
async function getThemeMode(): Promise<ThemeMode> {
  const stored: { theme?: unknown } = await chrome.storage.local.get('theme')
  const v = stored.theme
  return v === 'light' || v === 'dark' ? v : 'auto'
}
function resolveDark(mode: ThemeMode): boolean {
  return mode === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches : mode === 'dark'
}

async function takeover(): Promise<void> {
  // 简报 Step 3：location.href 匹配 .md 才接管（manifest matches 之外的双保险）
  if (!MD_PATH_RE.test(location.pathname)) return

  const title = document.title || decodeURIComponent(location.pathname.split('/').pop() || 'md')

  let src: string
  try {
    src = await fetchSource(location.href)
  } catch (e) {
    console.warn('[mdmo] fetchFile 失败，降级为 DOM 文本接管', e)
    src = document.body?.innerText ?? ''
    if (src.trim() === '') {
      console.warn('[mdmo] DOM 文本为空，显示错误页')
      showErrorPage(title, e instanceof Error ? e.message : String(e))
      return
    }
  }

  let rendered: ReturnType<typeof renderMarkdown>
  try {
    rendered = renderMarkdown(src, { baseUrl: location.href })
  } catch (e) {
    console.warn('[mdmo] renderMarkdown 异常，显示错误页', e)
    showErrorPage(title, e instanceof Error ? e.message : String(e))
    return
  }

  // 整文档替换：head 注 charset + color-scheme/viewport（applyTheme auto 通道依赖
  // prefers-color-scheme，color-scheme meta 让 UA 默认色同步）+ 原标题；body 挂 .mdmo 宿主 class
  document.documentElement.innerHTML =
    `<head><meta charset="utf-8">` +
    `<meta name="color-scheme" content="light dark">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${escapeHtml(title)}</title></head>` +
    `<body class="mdmo">${rendered.html}</body>`

  // 顺序钉死：替换 → mermaid → TOC → 主题。mermaid 配色是水合时按主题「烧」进 SVG 的，
  // 主题变化必须经 rerenderIfMd 整页重渲染才能跟随（applyTheme 只翻 CSS 变量）
  const mode = await getThemeMode()
  const dark = resolveDark(mode)
  const sandboxUrl = chrome.runtime.getURL('echarts/sandbox.html')
  hydrateEcharts(document.body, dark ? 'dark' : 'light', { sandboxUrl })
  enhanceCodeBlocks(document.body)
  hydrateMermaid(document.body, dark ? 'dark' : 'light')
    .catch((e: unknown) => console.warn('[mdmo] mermaid 水合失败', e))
    .finally(() => enhanceDiagrams(document.body, { echarts: { sandboxUrl, theme: dark ? 'dark' : 'light' } }))
  document.body.appendChild(createTocPanel(rendered.toc))
  // 批注层幂等重挂：整文档替换后节点随模块单例存活，重挂即恢复墨迹与会话态（spec 决策 12）
  mountAnnotate()
  applyTheme(document, mode)
}

// 主题热切换重渲染：popup 切换（storage.onChanged）与系统主题切换（matchMedia change，
// 仅 auto 模式需要）都触发整页重渲染；列表器挂 window/chrome 层，整文档替换后仍存活
async function rerenderIfMd(): Promise<void> {
  if (MD_PATH_RE.test(location.pathname)) await takeover()
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.theme) void rerenderIfMd()
})
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  void getThemeMode().then(mode => {
    if (mode === 'auto') void rerenderIfMd()
  })
})

void takeover()
