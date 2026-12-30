// 共享色板层：mermaid 与 echarts 两个图表通道共用的分类色板与主题 token。
// 取色同源 mermaid.ts THEME_VARIABLES（暖米色底 / 暖炭黑文字 / 赤陶橙强调色）。

// 分类色板（饼图切片 pie1..12、时间线/旅程 cScale0..11）：暖色为主 + 蓝绿/蓝紫互补锚点，
// 保证红绿色盲下相邻槽位仍可区分。经 dataviz 六检验证（OKLab 明度带、色度下限、相邻对
// CVD ΔE>=6、普通视觉 ΔE>=15、表面对比）后入库，顺序即消费顺序——**勿重排、勿增删**，
// 改动任何一项都必须重跑验证。两个遗留 WARN 均有次级编码豁免：切片有表面色间隙 +
// 百分比直标 + 图例；时间线分区框内有文字标签。
export const CATEGORICAL: Record<'light' | 'dark', string[]> = {
  light: ['#D97757', '#007A5B', '#D19E3F', '#8F3F7C', '#C46540', '#3568A0', '#E08B6D', '#5560B0', '#C2A21A', '#8A4470', '#E07B3A', '#2E7D4F'],
  dark: ['#D47352', '#007A5B', '#B0892C', '#8F3F7C', '#C46540', '#3568A0', '#C67A5C', '#5560B0', '#9E8F20', '#9A5580', '#C67A3C', '#0B7A50'],
}

export interface EchartsThemeTokens {
  backgroundColor: string
  ink: string
  accent: string
  line: string
  splitLine: string
  palette: string[]
  fontFamily: string
  fontSize: number
}

export function echartsThemeTokens(theme: 'light' | 'dark'): EchartsThemeTokens {
  const light = theme === 'light'
  return {
    backgroundColor: light ? '#FAF9F5' : '#141413',
    ink: light ? '#141413' : '#F0EEE6',
    accent: light ? '#D97757' : '#E88B6A',
    line: '#8A8171',
    splitLine: light ? '#E3DFD3' : '#3B382F',
    palette: CATEGORICAL[theme],
    fontFamily: "'Segoe UI', system-ui, 'PingFang SC', 'Microsoft YaHei', sans-serif",
    fontSize: 15,
  }
}
