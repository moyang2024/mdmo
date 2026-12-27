import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

// src/guide/index.html → guide.html、src/popup/index.html → popup.html：
// vite 的 html 产物按「相对 root 的路径」落盘（dist/src/guide/index.html），而 manifest
// 与 onInstalled/popup 引用的是根级 guide.html / popup.html，必须拍平。
// generateBundle 里改 bundle 键在 rolldown 下被禁用（assigns to bundle variable → ignored），
// 故退到 closeBundle：文件已落盘，fs 搬到根级并清掉空的 src/ 层级。
// 页面内相对引用（../../xxx.js）是 vite 按旧位置算的，搬平后要同步降两级成 ./。
function flattenHtmlOutputs(distDir: string): Plugin {
  return {
    name: 'chrome-flatten-html-outputs',
    closeBundle() {
      const nestedDir = join(distDir, 'src')
      if (!existsSync(nestedDir)) return
      for (const page of ['guide', 'popup']) {
        const from = join(nestedDir, page, 'index.html')
        if (!existsSync(from)) continue
        const html = readFileSync(from, 'utf8').replaceAll('../../', './')
        writeFileSync(join(distDir, `${page}.html`), html)
      }
      rmSync(nestedDir, { recursive: true, force: true })
    },
  }
}

// Task 11 起本构建改为 app 多入口模式：background.ts + guide/index.html + popup/index.html，
// 产物 = background.js + guide.html + popup.html（名字与 manifest 引用一致）。
// MV3 SW 是经典脚本：background.ts 无任何 import/export，单入口单 chunk 的输出不含
// import/export 语句，仍是合法经典脚本（manifest 因此不带 type:"module"）。
// entryFileNames 按入口分流：background 固定名（manifest 引用一致），guide/popup 的
// main.ts 入口都叫 main，带 [hash] 避免互相覆盖。
// base './'：chrome-extension:// 页面里资源引用必须是相对路径；
// modulePreload 关掉：扩展页面不需要 preload polyfill，别把它混进 background.js。
// public/（manifest.json）由 vite copyPublicDir 拷进 dist（app 模式同样生效）。
const distDir = fileURLToPath(new URL('./dist', import.meta.url))

export default defineConfig({
  base: './',
  plugins: [flattenHtmlOutputs(distDir)],
  publicDir: 'public',
  build: {
    outDir: distDir,
    // content 构建先跑且已清空 dist；本构建只追加，不得抹掉 content.js/content.css
    emptyOutDir: false,
    modulePreload: false,
    rollupOptions: {
      input: {
        background: fileURLToPath(new URL('./src/background.ts', import.meta.url)),
        guide: fileURLToPath(new URL('./src/guide/index.html', import.meta.url)),
        popup: fileURLToPath(new URL('./src/popup/index.html', import.meta.url)),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.facadeModuleId?.endsWith('src/background.ts') ? 'background.js' : '[name]-[hash].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: '[name]-[hash][extname]',
        // 产物纯 ASCII（本配置的 background.js 错误文案含中文）：Chromium 对含非 ASCII
        // 字符的压缩产物会在扩展加载时误报「文件不是 UTF-8 编码」（chromium issue
        // 395595611，合法 UTF-8 也报）。oxc codegen asciiOnly 把字符串/模板/正则字面量
        // 与标识符里的非 ASCII 转义为 \uXXXX，语义不变（tagged template raw 文本除外）。
        minify: { compress: true, mangle: true, codegen: { asciiOnly: true } },
      },
    },
  },
})
