// 样例产物生成脚本（Task 9 Step 1）：
//   1. 用 iconv-lite 把固定中文内容按 GBK 编码写入 gbk-sample.md
//   2. 用脚本内置数据从零构建 1x1 PNG 写入 sample-image.png（不依赖任何二进制资源）
// 产物随源码一并提交；脚本可重复运行（幂等），每次产出字节级一致。
// 运行：node samples/make-fixtures.mjs
import { writeFileSync, readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import iconv from 'iconv-lite'

const GBK_CONTENT = `# GBK 编码样例

这是一个以 **GBK** 编码保存的中文样例文档，用于验证 mdmo 的编码探测能力：
decodeText 按「UTF-16 BOM → UTF-8 BOM → UTF-8 strict → GB18030 回退」的固定顺序解码，
本文件不是合法 UTF-8，因此走 GB18030 回退通道，中文显示无乱码。

## 特性检查

| 检查项 | 说明 |
| ------ | ---- |
| 编码 | GBK / GB18030 兼容 |
| 探测 | UTF-8 strict 解码失败后回退 |
| 中文标点 | ，。、「」『』！？ |

## 正文

普通段落，包含 [文档间跳转](./full.md)、**加粗**、*斜体*、\`行内代码\` 与 ~~删除线~~。

1. 列表项一
2. 列表项二
3. 列表项三
`

const gbkPath = new URL('./gbk-sample.md', import.meta.url)
writeFileSync(gbkPath, iconv.encode(GBK_CONTENT, 'gbk'))

// —— 1x1 PNG：IHDR/IDAT/IEND 手工组装，像素取主题强调色 #D97757（赤陶橙）——

// PNG 标准要求每个 chunk 带 CRC-32（多项式 0xEDB88320）
function crc32(buf) {
  let crc = 0xffffffff
  for (const byte of buf) {
    let c = (crc ^ byte) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(1, 0) // width = 1
ihdr.writeUInt32BE(1, 4) // height = 1
ihdr[8] = 8 // bit depth
ihdr[9] = 2 // color type 2 = truecolor RGB
// 其余字节（压缩/滤波/隔行）均为 0

// 扫描线：1 字节滤波器类型 0 + RGB 三通道
const rawScanline = Buffer.from([0, 0xd9, 0x77, 0x57])
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), // PNG 签名
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(rawScanline)),
  chunk('IEND', Buffer.alloc(0)),
])

const pngPath = new URL('./sample-image.png', import.meta.url)
writeFileSync(pngPath, png)

// —— 写后自校验：产物损坏（如依赖/编码问题）直接让脚本失败，不静默提交坏产物 ——

const writtenPng = readFileSync(pngPath)
if (!writtenPng.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
  throw new Error('sample-image.png 签名校验失败')
}
if (writtenPng.readUInt32BE(16) !== 1 || writtenPng.readUInt32BE(20) !== 1) {
  throw new Error('sample-image.png 尺寸校验失败（应为 1x1）')
}

const writtenGbk = readFileSync(gbkPath)
const roundTrip = iconv.decode(writtenGbk, 'gbk')
if (roundTrip !== GBK_CONTENT) {
  throw new Error('gbk-sample.md 编码往返校验失败')
}

console.log('生成完成：')
console.log(`  gbk-sample.md     ${writtenGbk.length} 字节（GBK 编码）`)
console.log(`  sample-image.png  ${writtenPng.length} 字节（1x1 #D97757）`)
