// 样例产物生成脚本（Task 9 Step 1；fix round 1 改为可见尺寸）：
//   1. 用 iconv-lite 把固定中文内容按 GBK 编码写入 gbk-sample.md
//   2. 用脚本内置数据从零构建 320x200 PNG 写入 sample-image.png（不依赖任何二进制资源）：
//      红底 #D97757 + 中央 80x80 白方块——1x1 版本「加载成功但不可见」，曾致宿主端误判产品 bug，
//      夹具须肉眼可辨以验证「真的渲染出来了」
// 产物随源码一并提交；脚本可重复运行（幂等），每次产出字节级一致。
// 运行：node samples/make-fixtures.mjs
import { writeFileSync, readFileSync } from 'node:fs'
import { deflateSync, inflateSync } from 'node:zlib'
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

// —— 320x200 PNG：IHDR/IDAT/IEND 手工组装 ——
// 红底（#D97757 项目强调色）+ 中央 80x80 白色方块：两块纯色区域肉眼可辨，
// 用于宿主端「图片真的加载并渲染出来了」的可见性验证（首版 1x1 不可见，曾致误判产品 bug）。

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const PNG_WIDTH = 320
const PNG_HEIGHT = 200
const SQUARE = 80
const BG = [0xd9, 0x77, 0x57] // #D97757
const WHITE = [0xff, 0xff, 0xff]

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

// 原始像素数据：每行 = 1 字节滤波器类型（0=None）+ 每像素 RGB 三通道
const squareX0 = (PNG_WIDTH - SQUARE) / 2
const squareY0 = (PNG_HEIGHT - SQUARE) / 2
const raw = Buffer.alloc(PNG_HEIGHT * (1 + PNG_WIDTH * 3))
for (let y = 0; y < PNG_HEIGHT; y++) {
  const rowStart = y * (1 + PNG_WIDTH * 3)
  raw[rowStart] = 0 // 滤波器类型 0
  for (let x = 0; x < PNG_WIDTH; x++) {
    const px = rowStart + 1 + x * 3
    const inSquare =
      x >= squareX0 && x < squareX0 + SQUARE && y >= squareY0 && y < squareY0 + SQUARE
    const [r, g, b] = inSquare ? WHITE : BG
    raw[px] = r
    raw[px + 1] = g
    raw[px + 2] = b
  }
}

const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(PNG_WIDTH, 0)
ihdr.writeUInt32BE(PNG_HEIGHT, 4)
ihdr[8] = 8 // bit depth
ihdr[9] = 2 // color type 2 = truecolor RGB
// 其余字节（压缩/滤波/隔行）均为 0

const png = Buffer.concat([
  PNG_SIGNATURE,
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0)),
])

const pngPath = new URL('./sample-image.png', import.meta.url)
writeFileSync(pngPath, png)

// —— 写后自校验：产物损坏（如依赖/编码问题）直接让脚本失败，不静默提交坏产物 ——

const writtenPng = readFileSync(pngPath)

// 签名
if (!writtenPng.subarray(0, 8).equals(PNG_SIGNATURE)) {
  throw new Error('sample-image.png 签名校验失败')
}

// 逐块 CRC 校验 + IHDR 尺寸，顺路捕获 IDAT 数据
let ihdrSeen = false
let idatData = null
let offset = 8
while (offset + 12 <= writtenPng.length) {
  const len = writtenPng.readUInt32BE(offset)
  const type = writtenPng.toString('ascii', offset + 4, offset + 8)
  const bodyStart = offset + 8
  if (bodyStart + len + 4 > writtenPng.length) throw new Error(`sample-image.png ${type} 块长度越界`)
  if (writtenPng.readUInt32BE(bodyStart + len) !== crc32(writtenPng.subarray(offset + 4, bodyStart + len))) {
    throw new Error(`sample-image.png ${type} 块 CRC 校验失败`)
  }
  if (type === 'IHDR') {
    if (writtenPng.readUInt32BE(bodyStart) !== PNG_WIDTH || writtenPng.readUInt32BE(bodyStart + 4) !== PNG_HEIGHT) {
      throw new Error(`sample-image.png 尺寸校验失败（应为 ${PNG_WIDTH}x${PNG_HEIGHT}）`)
    }
    ihdrSeen = true
  }
  if (type === 'IDAT' && idatData === null) {
    idatData = writtenPng.subarray(bodyStart, bodyStart + len)
  }
  offset = bodyStart + len + 4
}
if (!ihdrSeen) throw new Error('sample-image.png 缺少 IHDR 块')
if (idatData === null) throw new Error('sample-image.png 缺少 IDAT 块')

// 像素抽查：解压 IDAT 验证红底与中央白方块确实存在（两个纯色区域 = 可见性验证的物质基础）
function pixelAt(x, y, idat) {
  const rowStart = y * (1 + PNG_WIDTH * 3)
  const i = rowStart + 1 + x * 3
  return [idat[i], idat[i + 1], idat[i + 2]]
}
const idat = inflateSync(idatData)
if (idat.length !== PNG_HEIGHT * (1 + PNG_WIDTH * 3)) throw new Error('sample-image.png IDAT 解压长度不符')
const center = pixelAt(PNG_WIDTH >> 1, PNG_HEIGHT >> 1, idat)
const corner = pixelAt(0, 0, idat)
const squareCorner = pixelAt(squareX0, squareY0, idat)
if (JSON.stringify(corner) !== JSON.stringify(BG)) throw new Error('sample-image.png 背景色校验失败（应为 #D97757）')
if (JSON.stringify(center) !== JSON.stringify(WHITE) || JSON.stringify(squareCorner) !== JSON.stringify(WHITE)) {
  throw new Error('sample-image.png 中央白方块校验失败')
}

const writtenGbk = readFileSync(gbkPath)
const roundTrip = iconv.decode(writtenGbk, 'gbk')
if (roundTrip !== GBK_CONTENT) {
  throw new Error('gbk-sample.md 编码往返校验失败')
}

console.log('生成完成：')
console.log(`  gbk-sample.md     ${writtenGbk.length} 字节（GBK 编码）`)
console.log(`  sample-image.png  ${writtenPng.length} 字节（${PNG_WIDTH}x${PNG_HEIGHT} 红底 #D97757 + 中央 ${SQUARE}x${SQUARE} 白方块，自校验通过）`)
