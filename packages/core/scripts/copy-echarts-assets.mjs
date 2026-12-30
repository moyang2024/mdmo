/**
 * 复制 echarts 沙箱资产三元组到宿主 dist（两宿主同构）：
 *   node scripts/copy-echarts-assets.mjs <destDir>
 * 落盘文件名钉死（模板内相对引用 ./sandbox-main.js ./echarts.min.js 同名）：
 *   src/assets/echarts-sandbox.html → <destDir>/sandbox.html
 *   dist/echarts-sandbox-main.js    → <destDir>/sandbox-main.js
 *   echarts/dist/echarts.min.js     → <destDir>/echarts.min.js（回退 echarts.js）
 * 缺任一源文件报错退出非零。
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const coreRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const destDir = process.argv[2]
if (!destDir) {
  console.error('用法：node scripts/copy-echarts-assets.mjs <destDir>')
  process.exit(1)
}

function die(message) {
  console.error(message)
  process.exit(1)
}

// UMD dist 定位：require.resolve 依次试 echarts.min.js → echarts.js；
// 包 exports map 不放行子路径时回退到包根目录直接拼盘找同名文件。
function resolveEchartsDist() {
  const require = createRequire(import.meta.url)
  for (const sub of ['echarts/dist/echarts.min.js', 'echarts/dist/echarts.js']) {
    try {
      return require.resolve(sub)
    } catch {
      // 下一候选
    }
  }
  try {
    const pkgRoot = path.dirname(require.resolve('echarts/package.json'))
    for (const rel of ['dist/echarts.min.js', 'dist/echarts.js']) {
      const candidate = path.join(pkgRoot, rel)
      if (existsSync(candidate)) return candidate
    }
  } catch {
    // echarts 未安装 → 落到报错
  }
  die('echarts 安装异常/版本无 UMD dist：echarts/dist/echarts.min.js 与 echarts/dist/echarts.js 均未找到')
}

mkdirSync(destDir, { recursive: true })
const pairs = [
  [path.join(coreRoot, 'src', 'assets', 'echarts-sandbox.html'), 'sandbox.html'],
  [path.join(coreRoot, 'dist', 'echarts-sandbox-main.js'), 'sandbox-main.js'],
  [resolveEchartsDist(), 'echarts.min.js'],
]
for (const [src, name] of pairs) {
  if (!existsSync(src)) die(`源文件缺失：${src}（沙箱主构建产物需先 pnpm --filter @mdmo/core build）`)
  copyFileSync(src, path.join(destDir, name))
}
console.log(`echarts 沙箱资产三元组已复制 → ${destDir}（sandbox.html / sandbox-main.js / echarts.min.js）`)
