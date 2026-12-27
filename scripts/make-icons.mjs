// 图标生成：branding/icon*.svg → 各尺寸 PNG（Chrome manifest + VSCode + 商店主图）
// 依赖：@resvg/resvg-js（纯 WASM 栅格化，无系统依赖）。产物已入库，改动 SVG 后重跑。
import { Resvg } from '@resvg/resvg-js'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const full = readFileSync(resolve(root, 'branding/icon.svg'), 'utf8')
const mono = readFileSync(resolve(root, 'branding/icon-mono.svg'), 'utf8')

const render = (svg, size) => new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()

// Chrome manifest icons：16/32/48 用简化版（小尺寸可读），128 用完整版
const chromeDir = resolve(root, 'packages/chrome/public/icons')
mkdirSync(chromeDir, { recursive: true })
for (const size of [16, 32, 48]) writeFileSync(resolve(chromeDir, `icon${size}.png`), render(mono, size))
writeFileSync(resolve(chromeDir, 'icon128.png'), render(full, 128))

// VSCode 扩展图标：128 完整版
writeFileSync(resolve(root, 'packages/vscode/icon.png'), render(full, 128))

// 商店主图 / 宣传素材母版
mkdirSync(resolve(root, 'branding/store'), { recursive: true })
writeFileSync(resolve(root, 'branding/store/icon-1024.png'), render(full, 1024))

console.log('icons generated: chrome 16/32/48/128, vscode 128, store 1024')
