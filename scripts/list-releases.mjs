// 列出 releases/ 下的产物与大小
import { readdirSync, statSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'releases')
console.log('releases/:')
for (const f of readdirSync(dir)) {
  const kb = (statSync(resolve(dir, f)).size / 1024 / 1024).toFixed(2)
  console.log(`  ${f}  (${kb} MB)`)
}
