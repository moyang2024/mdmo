// 图标生成：branding/icon.svg → 各尺寸 PNG（Chrome manifest + VSCode + 商店主图）。
// 依赖 @resvg/resvg-js。字形来源：Font Awesome Free "markdown"（CC BY 4.0，README 有署名）。
// FA 字形本身为 16px 网格设计，全尺寸同源缩放即可，无需再分小尺寸简化版。
import { Resvg } from '@resvg/resvg-js'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const full = readFileSync(resolve(root, 'branding/icon.svg'), 'utf8')

const render = (svg, size) => new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()

// Chrome manifest icons：16/32/48/128 + VSCode 128 + 商店主图 1024
const chromeDir = resolve(root, 'packages/chrome/public/icons')
mkdirSync(chromeDir, { recursive: true })
for (const size of [16, 32, 48, 128]) writeFileSync(resolve(chromeDir, `icon${size}.png`), render(full, size))
writeFileSync(resolve(root, 'packages/vscode/icon.png'), render(full, 128))
writeFileSync(resolve(root, 'branding/store/icon-1024.png'), render(full, 1024))

function registrySafe(p) {
  return p
}

console.log('icons generated: chrome 16/32/48/128, vscode 128, store 1024')
