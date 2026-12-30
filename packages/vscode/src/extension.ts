/**
 * packages/vscode/src/extension.ts —— 扩展宿主（Task 13）。
 *
 * 职责边界（简报逐字）：渲染全在 webview，宿主只搬运文本与资产 URI，**无任何文件写入调用**。
 *
 * 消息契约（protocol.ts union，双方逐字对齐）：
 *   宿主 → webview：{type:'update', text, baseUrl, theme} / {type:'assetsResolved', uris}
 *   webview → 宿主：{type:'ready'} / {type:'assets', refs} / {type:'openMd', path} / {type:'openExternal', url}
 *
 * 资产两阶段解析：webview 先以 __mdmo_asset_<n>__ 占位渲染并上报绝对 file:// URL refs，
 * 宿主逐个 asWebviewUri 换成 webview 可加载的资源 URI，按下标回包（等长即对齐）。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { decodeText } from '@mdmo/core/src/decode'
import * as vscode from 'vscode'
import type { HostToWebview, WebviewToHost } from './protocol'

const DEBOUNCE_MS = 300

// 面板注册表（简报钉死）：Map<uriString, { panel, docUri, timer }>，每文件一个面板
interface PanelEntry {
  panel: vscode.WebviewPanel
  docUri: vscode.Uri
  timer: ReturnType<typeof setTimeout> | undefined
}
const panels = new Map<string, PanelEntry>()

// ---- 类型守卫：消息路由的收窄只走 protocol.ts union ----

function isMsg<T extends WebviewToHost['type']>(msg: unknown, type: T): msg is Extract<WebviewToHost, { type: T }> {
  return typeof msg === 'object' && msg !== null && (msg as { type?: unknown }).type === type
}

// ---- webview 构建产物资产定位（不硬编码 hash 名）----
//
// 实现选型（简报给出的两案任选其一）：选 (b) 启动时扫描 assets/ 目录按扩展名挑——
// 无需动 Task 12 的 vite.config（manifest 方案要求 build.manifest:true 并重出产物）。
// vite 默认入口命名 index-[hash].js：assets/ 下入口 js 恰有一个 index-*.js（mermaid 等
// 动态 chunk 由入口按 import.meta.url 相对解析，无需宿主介入）；css 全部注入。

interface AssetNames {
  entryJs: string
  css: string[]
}

let cachedAssetNames: AssetNames | null = null

function assetNames(extensionUri: vscode.Uri): AssetNames {
  if (cachedAssetNames) return cachedAssetNames
  const assetsDir = vscode.Uri.joinPath(extensionUri, 'media', 'webview', 'assets').fsPath
  const files = readdirSync(assetsDir)
  const entryJs = files.filter((f) => /^index-.+\.js$/.test(f))
  if (entryJs.length !== 1) {
    throw new Error(`webview 产物异常：assets/ 下入口 js 应恰有一个 index-*.js，实得 ${entryJs.length} 个（请先 pnpm build）`)
  }
  const css = files.filter((f) => f.endsWith('.css')).sort()
  cachedAssetNames = { entryJs: entryJs[0], css }
  return cachedAssetNames
}

// CSP 模板（裁定钉死值：img-src 含 https:——Chrome 对用户文档里的远程图默认加载，
// VSCode 拦下即两端不一致；style-src 保留 'unsafe-inline' 供内联样式与宿主壳；
// script-src 含 'unsafe-eval' + 'unsafe-inline'：echarts 沙箱在 VSCode 走全内联 srcdoc
// （资源加载器拒绝 iframe 主文档加载 .html；不透明源里 service worker 被禁、外部脚本
// 静默挂死——故 echarts/sandbox-main 全内联进 srcdoc），srcdoc 继承宿主 CSP，内联执行
// 与三档求值的 eval 只能由宿主放行。围栏代码仍关在 sandbox="allow-scripts" 不透明源
// iframe 里，沙箱自身 meta CSP 再收紧为 inline+eval 零网络——放行不扩大围栏代码可达面，
// 预览正文经 DOMPurify 消毒无脚本注入面）
function cspFor(cspSource: string): string {
  return `default-src 'none'; style-src ${cspSource} 'unsafe-inline'; img-src ${cspSource} data: https:; font-src ${cspSource}; frame-src ${cspSource}; script-src ${cspSource} 'unsafe-eval' 'unsafe-inline'`
}

function buildHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  const { entryJs, css } = assetNames(extensionUri)
  const toRes = (name: string): string =>
    webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'webview', 'assets', name)).toString()
  const cssTags = css.map((f) => `<link rel="stylesheet" href="${toRes(f)}" />`).join('\n    ')
  return `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="${cspFor(webview.cspSource)}" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>mdmo 预览</title>
    <style>body{margin:0}#root{box-sizing:border-box;min-height:100vh;padding:8px}</style>
    ${cssTags}
    <script type="module" src="${toRes(entryJs)}"></script>
  </head>
  <body>
    <div id="root" class="mdmo"></div>
  </body>
</html>`
}

// ---- 宿主 → webview ----

// 预览主题解析：设置项 mdmo.theme（auto/light/dark）；auto 跟随 VSCode 主题
// （HighContrast 归暗、HighContrastLight 归明），light/dark 为手动锁定
function themeNow(): 'light' | 'dark' {
  const configured = vscode.workspace.getConfiguration('mdmo').get<string>('theme', 'auto')
  if (configured === 'light' || configured === 'dark') return configured
  const kind = vscode.window.activeColorTheme.kind
  return kind === vscode.ColorThemeKind.Light || kind === vscode.ColorThemeKind.HighContrastLight ? 'light' : 'dark'
}

// 预览文本获取策略：非脏文档按原始字节经 core decodeText 解码（与 Chrome 同源），脏文档用编辑器文本。
// 依据：VSCode 默认不做编码自动探测（files.autoGuessEncoding 默认关），GBK 等 UTF-8 strict 失败的文件
// 在 text document 里就已经是乱码——getText() 救不回来，必须从字节重解。脏文档的字节不含未保存输入，
// 且用户实时输入基于已载入文本，getText() 即其所见；保存后（isDirty 变 false）下次刷新自然切回字节解码，
// 两个分支对同一份已保存内容结果一致，无跳变。
function getDocText(doc: vscode.TextDocument): string {
  if (doc.isDirty) return doc.getText()
  try {
    return decodeText(readFileSync(doc.uri.fsPath))
  } catch {
    return doc.getText() // 文件被删/不可读等：回退编辑器文本，预览保持可用
  }
}

// 推一帧渲染。text 缺省时（ready/主题广播路径）现取文档全文；
// 文件已不可读（被删等）则保持面板现渲染，不白屏。
function postUpdate(entry: PanelEntry, text?: string): void {
  const send = (t: string): void => {
    // 面板已 dispose（注册表已清）即丢弃：杜绝向已销毁 webview postMessage
    if (panels.get(entry.docUri.toString()) !== entry) return
    const msg: HostToWebview = { type: 'update', text: t, baseUrl: entry.docUri.toString(), theme: themeNow() }
    void entry.panel.webview.postMessage(msg)
  }
  if (text !== undefined) {
    send(text)
    return
  }
  void vscode.workspace.openTextDocument(entry.docUri).then(
    (doc) => send(getDocText(doc)),
    () => {
      /* 不可读：静默保持现渲染 */
    },
  )
}

// assets.refs → assetsResolved.uris：按下标逐个映射（裁定：refs 是 file:///E:/… URL 字符串，
// 用 Uri.parse——Uri.file 会把整串 URL 当路径）。个别 ref 解析失败原样回传，保住下标对齐。
function resolveAssets(entry: PanelEntry, refs: string[]): void {
  const uris = refs.map((ref) => {
    try {
      const uri = vscode.Uri.parse(ref)
      return uri.scheme === 'file' ? entry.panel.webview.asWebviewUri(uri).toString() : ref
    } catch {
      return ref
    }
  })
  const msg: HostToWebview = { type: 'assetsResolved', uris }
  void entry.panel.webview.postMessage(msg)
}

// ---- webview → 宿主（openMd / openExternal）----

// openMd.path 是文件系统绝对路径（正斜杠，webview 侧已解码）：经 vscode.openWith 直达
// 本扩展编辑器（与「设为默认」后的双击行为一致），已打开时则聚焦现有面板
async function openMd(fsPath: string): Promise<void> {
  if (typeof fsPath !== 'string' || fsPath.length === 0) return
  const uri = vscode.Uri.file(fsPath)
  await vscode.commands.executeCommand('vscode.openWith', uri, 'mdmo.preview')
}

// 宿主侧同样只放行 http/https（webview 已有一道判定，此处双保险）
async function openExternal(url: string): Promise<void> {
  let uri: vscode.Uri
  try {
    uri = vscode.Uri.parse(url)
  } catch {
    return
  }
  if (uri.scheme !== 'http' && uri.scheme !== 'https') return
  await vscode.env.openExternal(uri)
}

// ---- 面板生命周期（CustomReadonlyEditorProvider）----

// provider 面板接线：注册表/消息协议/HTML 与原 openPanel 相同，只是面板由 VSCode 创建——
// 这是成为 .md「默认打开方式」的正式通道（workbench.editorAssociations / 「打开方式」均指向
// viewType mdmo.preview）。localResourceRoots 仍须在 html 之前挂到 panel.webview.options。
function wirePanel(context: vscode.ExtensionContext, docUri: vscode.Uri, panel: vscode.WebviewPanel): void {
  const key = docUri.toString()
  // 标签页只显示文件名（与普通编辑器标签一致）；编辑器身份由 displayName 在「打开方式」里表达
  panel.title = basename(docUri.fsPath)
  panel.webview.options = {
    enableScripts: true,
    // localResourceRoots 面板创建时固定：文档所在目录必须显式授权——VSCode 默认只放行
    // 白名单子树，缺省白名单不含文档目录时 asWebviewUri(文档旁图片) 的请求一律拒载（403）。
    // 文档目录在创建时已定（同一文档后续不变），无需动态更新；media/webview 供壳的 js/css/字体。
    localResourceRoots: [vscode.Uri.file(dirname(docUri.fsPath)), vscode.Uri.joinPath(context.extensionUri, 'media', 'webview')],
  }
  const entry: PanelEntry = { panel, docUri, timer: undefined }
  panels.set(key, entry)

  // dispose 清注册表与去抖 timer（注销表与 timer 是仅有的两处需回收的状态）
  panel.onDidDispose(() => {
    if (entry.timer) clearTimeout(entry.timer)
    entry.timer = undefined
    panels.delete(key)
  }, null, context.subscriptions)

  panel.webview.onDidReceiveMessage((msg: unknown) => {
    if (isMsg(msg, 'ready')) {
      postUpdate(entry)
    } else if (isMsg(msg, 'assets')) {
      resolveAssets(entry, msg.refs)
    } else if (isMsg(msg, 'openMd')) {
      void openMd(msg.path)
    } else if (isMsg(msg, 'openExternal')) {
      void openExternal(msg.url)
    }
  }, null, context.subscriptions)

  // 先挂好 HTML（含入口脚本）：脚本 eval 即 post ready，宿主收到才推首个 update
  panel.webview.html = buildHtml(panel.webview, context.extensionUri)
}

// 只读自定义编辑器：预览不承载编辑——改源码走「打开方式 → 文本编辑器」，
// onDidChangeTextDocument 仍会对同一 uri 联动刷新本预览
class MdmoPreviewProvider implements vscode.CustomReadonlyEditorProvider<vscode.CustomDocument> {
  constructor(private readonly context: vscode.ExtensionContext) {}

  openCustomDocument(uri: vscode.Uri): vscode.CustomDocument {
    return { uri, dispose: () => {} }
  }

  resolveCustomEditor(document: vscode.CustomDocument, panel: vscode.WebviewPanel, _token: vscode.CancellationToken): void {
    wirePanel(this.context, document.uri, panel)
  }
}

export function activate(context: vscode.ExtensionContext): void {
  // mdmo.openPreview：命令面板无参（取当前活动编辑器）；editor/title 菜单与 openMd 带 Uri 入参。
  // 入口统一走 vscode.openWith（自定义编辑器正式通道），不再自行 createWebviewPanel
  const openPreview = (arg?: unknown): void => {
    const uri = arg instanceof vscode.Uri ? arg : vscode.window.activeTextEditor?.document.uri
    if (!uri) {
      vscode.window.showInformationMessage('mdmo 预览：请先打开一个 Markdown 文件')
      return
    }
    void vscode.commands.executeCommand('vscode.openWith', uri, 'mdmo.preview')
  }

  context.subscriptions.push(
    vscode.commands.registerCommand('mdmo.openPreview', openPreview),

    // 自定义编辑器注册：priority "default"（contributes 内）使本预览成为 *.md/.markdown
    // 的默认打开方式；supportsMultipleEditorsPerDocument:false 保证同文档复用同一编辑器实例，
    // 与按 URI 键控的注册表一一对应
    vscode.window.registerCustomEditorProvider(
      'mdmo.preview',
      new MdmoPreviewProvider(context),
      {
        webviewOptions: { retainContextWhenHidden: true, enableFindWidget: true },
        supportsMultipleEditorsPerDocument: false,
      },
    ),

    // 编辑去抖：只推本 doc（注册表按 URI 命中即过滤）；300ms 合并连续输入
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.contentChanges.length === 0) return // 纯状态位变更（脏标记等）不值得整帧重渲
      const entry = panels.get(e.document.uri.toString())
      if (!entry) return
      if (entry.timer) clearTimeout(entry.timer)
      entry.timer = setTimeout(() => {
        entry.timer = undefined
        postUpdate(entry, getDocText(e.document))
      }, DEBOUNCE_MS)
    }),

    // 主题广播：协议无独立 theme 消息，按「update 即全量状态」重推所有面板——
    // mermaid 配色是水合时按主题烧进 SVG 的，全量重渲才能跟随（applyTheme 只翻 CSS 变量）
    vscode.window.onDidChangeActiveColorTheme(() => {
      for (const entry of panels.values()) postUpdate(entry)
    }),

    // 手动主题设置：mdmo.theme（auto/light/dark）变更时同样全量重推
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('mdmo.theme')) return
      for (const entry of panels.values()) postUpdate(entry)
    }),
  )
}

export function deactivate(): void {
  /* 面板与监听均随扩展宿主回收，无额外清理项 */
}
