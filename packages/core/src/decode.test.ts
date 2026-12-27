import { describe, it, expect } from 'vitest'
import { decodeText } from './decode'

describe('编码探测解码', () => {
  it('UTF-8', () => expect(decodeText(new TextEncoder().encode('中文 content'))).toBe('中文 content'))
  it('UTF-8 BOM 剥除', () => expect(decodeText(new Uint8Array([0xEF, 0xBB, 0xBF, ...new TextEncoder().encode('x')]))).toBe('x'))
  it('GBK 回退', () => expect(decodeText(new Uint8Array([0xD6, 0xD0, 0xCE, 0xC4]))).toBe('中文')) // “中文”的 GBK 字节
  it('UTF-16LE BOM', () => expect(decodeText(new Uint8Array([0xFF, 0xFE, 0x26, 0x00]))).toBe('&'))
  it('坏字节不抛错', () => expect(() => decodeText(new Uint8Array([0xFF, 0xD6, 0xD0, 0x80]))).not.toThrow())
})
