/**
 * 编码探测解码：从文件原始字节还原文本。
 *
 * 顺序固定（Global Constraints）：
 * 1. UTF-16 BOM（FF FE → utf-16le / FE FF → utf-16be），剥除 BOM 后解码
 * 2. UTF-8 BOM（EF BB BF）剥除
 * 3. UTF-8 严格解码（fatal: true）
 * 4. 失败回退 GB18030（对任意字节序列都成功，坏字节永不抛错）
 */

const utf8Strict = new TextDecoder('utf-8', { fatal: true })
const utf16le = new TextDecoder('utf-16le')
const utf16be = new TextDecoder('utf-16be')
const gb18030 = new TextDecoder('gb18030')

export function decodeText(bytes: Uint8Array): string {
  // 1. UTF-16 BOM
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return utf16le.decode(bytes.subarray(2))
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return utf16be.decode(bytes.subarray(2))
  }

  // 2. UTF-8 BOM 剥除（剥除后的字节进入 strict 解码，内容无 BOM 残留）
  const rest =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
      ? bytes.subarray(3)
      : bytes

  // 3. UTF-8 strict → 4. GB18030 回退
  try {
    return utf8Strict.decode(rest)
  } catch {
    return gb18030.decode(rest)
  }
}
