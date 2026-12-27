// packages/vscode/src/protocol.ts —— webview ↔ 宿主通信协议（简报逐字，Task 13 依赖；
// 双方各自 import 或复制此 union）。
export type HostToWebview =
  | { type: 'update'; text: string; baseUrl: string; theme: 'light' | 'dark' }
  | { type: 'assetsResolved'; uris: string[] }              // 与 webview 上报 refs 按下标对齐
export type WebviewToHost =
  | { type: 'ready' }
  | { type: 'assets'; refs: string[] }                      // 绝对 file:// 路径数组
  | { type: 'openMd'; path: string }                        // 绝对路径
  | { type: 'openExternal'; url: string }
