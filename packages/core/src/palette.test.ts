import { describe, it, expect } from 'vitest'
import { CATEGORICAL, echartsThemeTokens } from './palette'

describe('palette', () => {
  it('CATEGORICAL 双主题各 12 槽且值与既有色板逐字一致（勿重排纪律的回归哨兵）', () => {
    expect(CATEGORICAL.light).toEqual(['#D97757', '#007A5B', '#D19E3F', '#8F3F7C', '#C46540', '#3568A0', '#E08B6D', '#5560B0', '#C2A21A', '#8A4470', '#E07B3A', '#2E7D4F'])
    expect(CATEGORICAL.dark).toEqual(['#D47352', '#007A5B', '#B0892C', '#8F3F7C', '#C46540', '#3568A0', '#C67A5C', '#5560B0', '#9E8F20', '#9A5580', '#C67A3C', '#0B7A50'])
  })
  it('echartsThemeTokens 形状完整且主题分流正确', () => {
    const l = echartsThemeTokens('light'); const d = echartsThemeTokens('dark')
    expect(l.backgroundColor).toBe('#FAF9F5'); expect(d.backgroundColor).toBe('#141413')
    expect(l.ink).toBe('#141413'); expect(d.ink).toBe('#F0EEE6')
    expect(l.accent).toBe('#D97757'); expect(d.accent).toBe('#E88B6A')
    expect(l.line).toBe('#8A8171'); expect(d.line).toBe('#8A8171')
    expect(l.splitLine).toBe('#E3DFD3'); expect(d.splitLine).toBe('#3B382F')
    expect(l.palette).toEqual(CATEGORICAL.light); expect(d.palette).toEqual(CATEGORICAL.dark)
    expect(l.fontSize).toBe(15); expect(typeof l.fontFamily).toBe('string')
  })
})
