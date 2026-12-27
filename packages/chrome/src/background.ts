/**
 * MV3 service worker：唯一职责 = 代 content script 读取本地 .md/.markdown 原始字节。
 * content script 上下文 fetch file:// 会被拦，SW 持 host_permissions ["file:///*"]
 * 可直接 fetch 本地文件（arrayBuffer 后经消息回传）。
 * 只读：无任何写入类 API 调用（反目标：预览绝不写用户文件）。
 */

// 消息协议（简报逐字，Task 11 依赖）：content→background
//   `{ type:'fetchFile', url:string }` → `{ ok:true, bytes:ArrayBuffer } | { ok:false, error:string }`
// bytes 的字节级直传依赖 manifest 的 "message_serialization":"structured_clone"（Chrome ≥148；
// 未开该键的旧版 Chrome 走 JSON 序列化，ArrayBuffer 退成 {}，content 端判别失败走降级路径）。
interface FetchFileRequest {
  type: 'fetchFile'
  url: string
}
type FetchFileResponse = { ok: true; bytes: ArrayBuffer } | { ok: false; error: string }

chrome.runtime.onMessage.addListener((raw: unknown, _sender, sendResponse): boolean => {
  const req = raw as Partial<FetchFileRequest> | null
  if (!req || req.type !== 'fetchFile' || typeof req.url !== 'string') return false

  let url: URL
  try {
    url = new URL(req.url)
  } catch {
    sendResponse({ ok: false, error: '无法解析的 URL' })
    return false
  }
  // 只放行 file:——本 SW 的存在意义就是读本地文件，其余协议一律拒绝
  if (url.protocol !== 'file:') {
    sendResponse({ ok: false, error: `不支持的协议：${url.protocol}` })
    return false
  }

  // fetch 异步：必须同步返回字面 true 保持消息通道，sendResponse 稍后回传
  // （MV3 官方模式；「listener 返回 Promise」的写法 Chrome 148 起才逐步铺开，true 模式全版本可用）
  fetch(url.href)
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`)
      return res.arrayBuffer()
    })
    .then(
      (bytes): FetchFileResponse => ({ ok: true, bytes }),
      (e: unknown): FetchFileResponse => ({
        ok: false,
        error: e instanceof Error ? e.message : String(e),
      }),
    )
    .then(sendResponse)
    // sendResponse 本身抛（页面已关/扩展重载导致上下文失效）不再外抛成 unhandled rejection
    .catch(() => {})
  return true
})

// 权限引导双通道之一：全新安装且「允许访问文件网址」未开启时，自动打开引导页。
// （spike 实测：该开关关闭时 Chrome 不向 file:// 页面注入 content script。）
// guide.html 由 vite 从 src/guide/index.html 构建；读取开关状态是只读调用，无任何写入类 API。
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason !== 'install') return
  void chrome.extension.isAllowedFileSchemeAccess().then((allowed) => {
    if (allowed) return
    void chrome.tabs.create({ url: 'guide.html' })
  })
})
