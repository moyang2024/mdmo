import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// webview 前端构建（Task 12）：多入口就是 index.html 一个 → root 指到 webview/，
// 产物落 media/webview/{index.html,assets/*}（简报钉死值；gitignore 已含 packages/vscode/media/，
// 产物不提交）。Task 13 宿主读取构建出的 index.html，把资源引用改写为 asWebviewUri。
// core 源码级依赖：alias 指到 ../core/src/index.ts（同 chrome 做法），theme/code/katex CSS
// 与 KaTeX 字体随本构建产出——app 模式下 assetsInlineLimit 默认 4096，字体按文件落 assets/
// （CSP font-src ${cspSource} 可放行），不内联。
export default defineConfig({
  root: 'webview',
  // 产物内资源引用用相对路径：宿主只按前缀改写即可指到 webview 资源根
  base: './',
  resolve: {
    alias: {
      '@mdmo/core': fileURLToPath(new URL('../core/src/index.ts', import.meta.url)),
    },
  },
  build: {
    // 相对 root（webview/）→ packages/vscode/media/webview（简报钉死值）
    outDir: '../media/webview',
    // outDir 在 root 外，vite 默认不清空，必须显式开启
    emptyOutDir: true,
    // 单入口无需 preload polyfill / modulepreload 注入（同 chrome）
    modulePreload: false,
  },
})
