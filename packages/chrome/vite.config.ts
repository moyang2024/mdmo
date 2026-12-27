import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// background 构建 + public/ 拷贝（Task 11 起再往本配置挂 html 页面）。
// MV3 SW 是经典脚本不能 ESM import → lib iife 单文件 background.js。
// public/（manifest.json）由 vite copyPublicDir 拷进 dist（lib 模式同样生效）。
export default defineConfig({
  publicDir: 'public',
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    // content 构建先跑且已清空 dist；本构建只追加，不得抹掉 content.js/content.css
    emptyOutDir: false,
    lib: {
      entry: fileURLToPath(new URL('./src/background.ts', import.meta.url)),
      formats: ['iife'],
      name: 'mdmoBackground',
      cssFileName: 'background',
    },
    rollupOptions: {
      output: { entryFileNames: 'background.js' },
    },
  },
})
