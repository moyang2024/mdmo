// Chrome 商店打包：packages/chrome/dist → releases/mdmo-chrome-v<version>.zip
// yazl 纯 Node 打包（跨平台，CI linux 与本地 Windows 一致），manifest 位于 zip 根。
import { readdirSync, mkdirSync, existsSync, rmSync, createWriteStream, readFileSync } from 'node:fs'
import { join, relative, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ZipFile } from 'yazl'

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

const zf = new ZipFile()
function addDir(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) addDir(p)
    else zf.addFile(p, relative(dist, p).replace(/\\/g, '/'))
  }
}
addDir(dist)
zf.outputStream.pipe(createWriteStream(out)).on('close', () => console.log('packed:', out))
zf.end()
