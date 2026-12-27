import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// content script 构建（简报钉死值）：lib 模式入口 src/content.ts → 单文件 content.js + content.css。
// iife 格式保证零 import/export 语句（content script 注入的是经典脚本）；
// rolldown 对 iife 强制 codeSplitting:false，mermaid 的动态 import 也内联进同一文件。
// core 以源码级依赖打包（alias 指到 src/index.ts），不依赖 core 的 dist 产物。
export default defineConfig({
  resolve: {
    alias: {
      '@mdmo/core': fileURLToPath(new URL('../core/src/index.ts', import.meta.url)),
    },
  },
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    // 本构建先跑，负责清空 dist（background 构建随后以 emptyOutDir:false 追加产物）
    emptyOutDir: true,
    lib: {
      entry: fileURLToPath(new URL('./src/content.ts', import.meta.url)),
      formats: ['iife'],
      name: 'mdmoContent',
      // cssCodeSplit:false 时全量 CSS 落在此名（vite resolveLibCssFilename → content.css）
      cssFileName: 'content',
    },
    cssCodeSplit: false,
    // KaTeX 字体必须内联 data URI：content.css 里的相对字体 URL 会按 file:// 页面解析 → 404
    assetsInlineLimit: 100_000_000,
    rollupOptions: {
      output: { entryFileNames: 'content.js' },
    },
  },
})
