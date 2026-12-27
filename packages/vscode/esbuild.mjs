// packages/vscode/esbuild.mjs —— 扩展宿主打包（Task 13）：src/extension.ts → out/extension.js。
// 钉死形态：cjs（VSCode 扩展宿主以 require 加载 main）+ external:['vscode']（运行时注入，
// 打进去反而解析不到）。platform:node 让 esbuild 自动把 node 内建模块置为 external。
import { build } from 'esbuild'

await build({
  entryPoints: ['src/extension.ts'],
  bundle: true,
  platform: 'node',
  // 桌面扩展宿主（engines ^1.85.0）随 Node 18；显式钉 target 保证产物语法可加载
  target: 'node18',
  format: 'cjs',
  external: ['vscode'],
  outfile: 'out/extension.js',
})
