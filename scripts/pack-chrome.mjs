// Chrome 商店打包：packages/chrome/dist → releases/mdmo-chrome-v<version>.zip
// 用 PowerShell Compress-Archive（Windows 主力环境，无额外依赖）。
import { execSync } from 'node:child_process'
import { readFileSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { version } = JSON.parse(readFileSync(resolve(root, 'packages/chrome/public/manifest.json'), 'utf8'))
const dist = resolve(root, 'packages/chrome/dist')
const outDir = resolve(root, 'releases')
const out = resolve(outDir, `mdmo-chrome-v${version}.zip`)

if (!existsSync(resolve(dist, 'manifest.json'))) {
  console.error('dist 不存在，先跑 pnpm build')
  process.exit(1)
}
mkdirSync(outDir, { recursive: true })
if (existsSync(out)) rmSync(out)
// Compress-Archive 需要把内容放进一级目录名的 zip：先平铺 dist 内容
execSync(
  `powershell -NoProfile -Command "Compress-Archive -Path '${dist.replace(/\//g, '\\')}\\*' -DestinationPath '${out.replace(/\//g, '\\')}' -Force"`,
  { stdio: 'inherit' },
)
console.log('packed:', out)
