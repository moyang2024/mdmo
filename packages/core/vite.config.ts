import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// core lib 构建 sanity（Task 9 Step 7）：入口 src/index.ts，ESM 产物，
// css（theme/code/katex）与 katex 字体资产随构建产出。
// 宿主（chrome/vscode）实际以源码级依赖把 core 打进各自 bundle，本产物用于独立集成校验。
export default defineConfig({
  build: {
    lib: {
      entry: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
      formats: ['es'],
      fileName: () => 'index.js',
    },
    // 注：lib 模式下 vite 强制把 CSS 引用的资产（KaTeX 字体）内联为 data URI 进 css——
    // 字体资产随 core.css 自包含产出（实测 assetsInlineLimit 在 lib 下不生效，vite 源码
    // shouldInline 对 build.lib 直接返回 true）。宿主按源码级依赖各自打包，走宿主自身的资产策略。
  },
})
