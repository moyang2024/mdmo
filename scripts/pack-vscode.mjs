// VSCode 商店打包：esbuild+vite 构建 → vsce 打 .vsix → releases/mdmo-vscode-v<version>.vsix
import { execSync } from 'node:child_process'
import { readFileSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pkgDir = resolve(root, 'packages/vscode')
const { version } = JSON.parse(readFileSync(resolve(pkgDir, 'package.json'), 'utf8'))
const preRelease = process.argv.includes('--pre-release')
const outDir = resolve(root, 'releases')
const suffix = preRelease ? '-pre' : ''
const out = resolve(outDir, `mdmo-vscode-v${version}${suffix}.vsix`)

mkdirSync(outDir, { recursive: true })
if (existsSync(out)) rmSync(out)
execSync('pnpm build', { cwd: pkgDir, stdio: 'inherit' })
execSync(
  `pnpm exec vsce package --allow-missing-repository --no-dependencies ${preRelease ? '--pre-release' : ''} -o "${out.replace(/\//g, '\\')}"`,
  { cwd: pkgDir, stdio: 'inherit' },
)
if (!existsSync(out)) {
  console.error('打包失败：产物不存在')
  process.exit(1)
}
console.log('packed:', out)
