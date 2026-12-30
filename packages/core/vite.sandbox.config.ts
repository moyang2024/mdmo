import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
// 沙箱 IIFE 构建：产物 dist/echarts-sandbox-main.js（追加进既有 dist，emptyOutDir:false）。
// asciiOnly 与 chrome content.js 同纪律：静态资产随 chrome dist 分发，同一拒载风险面。
export default defineConfig({
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: false,
    lib: { entry: fileURLToPath(new URL('./src/echarts-sandbox-entry.ts', import.meta.url)), formats: ['iife'], name: 'mdmoEchartsSandbox' },
    rollupOptions: { output: { entryFileNames: 'echarts-sandbox-main.js', minify: { compress: true, mangle: true, codegen: { asciiOnly: true } } } },
  },
})
