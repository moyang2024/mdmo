// mermaid 异步水合：core 渲染管线只产出占位 <pre class="mermaid">（见 highlight.ts fence 分流），
// 宿主把 DOM 插入页面后调用 hydrateMermaid，由 mermaid 把占位替换为 SVG。
// mermaid 全量包体大：只在真正水合时动态 import，core 的静态使用方（Chrome MV3 service worker
// 里只 render 不水合等场景）不被迫加载 mermaid。本模块严禁顶层静态 import('mermaid')。

// 主题变量采用墨阳 MD 主题色（暖米色底 / 暖炭黑文字 / 赤陶橙强调色）。
// 节点/子图/参与者填充用同色系暖底 + 赤陶橙描边，连线用暖灰保证明暗两套均可见；
// useMaxWidth 关闭（紧凑空间横向滚动而非缩成不可读的一小条，见 theme.css .mermaid 容器）。
const THEME_VARIABLES: Record<'light' | 'dark', Record<string, unknown>> = {
  light: {
    background: '#FAF9F5',
    primaryColor: '#F0EEE6',
    primaryTextColor: '#141413',
    primaryBorderColor: '#D97757',
    lineColor: '#8A8171',
    secondaryColor: '#FAF9F5',
    tertiaryColor: '#F5F1E8',
    clusterBkg: '#F0EEE6',
    clusterBorder: '#D97757',
    actorBkg: '#F0EEE6',
    actorBorder: '#D97757',
    actorTextColor: '#141413',
    actorLineColor: '#8A8171',
    signalTextColor: '#141413',
    noteBkgColor: '#F5E9D9',
    noteBorderColor: '#D97757',
    noteTextColor: '#141413',
    activationBkgColor: '#E08B6D',
    sequenceNumberColor: '#FAF9F5',
    edgeLabelBackground: '#FAF9F5',
    // ER 实体属性行斑马纹：不覆写时 base 主题从 mainBkg 推导偏白，与暖色系脱节
    rowOdd: '#FAF9F5',
    rowEven: '#ECE8DD',
    fontFamily: "'Segoe UI', system-ui, 'PingFang SC', 'Microsoft YaHei', sans-serif",
    fontSize: '15px',
  },
  dark: {
    background: '#141413',
    primaryColor: '#26241F',
    primaryTextColor: '#F0EEE6',
    primaryBorderColor: '#D97757',
    lineColor: '#8A8171',
    secondaryColor: '#141413',
    tertiaryColor: '#26241F',
    clusterBkg: '#26241F',
    clusterBorder: '#D97757',
    actorBkg: '#26241F',
    actorBorder: '#D97757',
    actorTextColor: '#F0EEE6',
    actorLineColor: '#8A8171',
    signalTextColor: '#F0EEE6',
    noteBkgColor: '#3A3226',
    noteBorderColor: '#D97757',
    // 不补 noteTextColor 时暗色 Note 文字走推导色，落在深底上不可读
    noteTextColor: '#F0EEE6',
    activationBkgColor: '#E08B6D',
    sequenceNumberColor: '#141413',
    edgeLabelBackground: '#26241F',
    // ER 实体属性行斑马纹：不覆写时 base 主题从 mainBkg 推导偏白，暗色下刺眼
    rowOdd: '#141413',
    rowEven: '#2E2B25',
    fontFamily: "'Segoe UI', system-ui, 'PingFang SC', 'Microsoft YaHei', sans-serif",
    fontSize: '15px',
  },
}

// 分类色板（饼图切片 pie1..12、时间线/旅程 cScale0..11）：暖色为主 + 蓝绿/蓝紫互补锚点，
// 保证红绿色盲下相邻槽位仍可区分。经 dataviz 六检验证（OKLab 明度带、色度下限、相邻对
// CVD ΔE>=6、普通视觉 ΔE>=15、表面对比）后入库，顺序即消费顺序——**勿重排、勿增删**，
// 改动任何一项都必须重跑验证。两个遗留 WARN 均有次级编码豁免：切片有表面色间隙 +
// 百分比直标 + 图例；时间线分区框内有文字标签。
const CATEGORICAL: Record<'light' | 'dark', string[]> = {
  light: ['#D97757', '#007A5B', '#D19E3F', '#8F3F7C', '#C46540', '#3568A0', '#E08B6D', '#5560B0', '#C2A21A', '#8A4470', '#E07B3A', '#2E7D4F'],
  dark: ['#D47352', '#007A5B', '#B0892C', '#8F3F7C', '#C46540', '#3568A0', '#C67A5C', '#5560B0', '#9E8F20', '#9A5580', '#C67A3C', '#0B7A50'],
}

// 把分类板按槽位写进主题变量，并落各图型的专属配色（全部经预览页明暗实渲验证）：
// - pieN 切片描边=表面色成 2px 间隙、opacity 1（默认 0.7 发灰）
// - cScaleN 时间线/旅程/看板/树图/思维导图分区填充；cScaleInvN 统一赤陶橙
//   （默认反色推导正是分区蓝线的元凶）；scaleLabelColor 一处覆盖全部分区文字
// - actorN 旅程执行者圆点（默认从 cScale 提亮推导出荧光绿）
// - vennN 维恩圈填充（默认与主题米色同色，圈与圈分不开）
// - 甘特：active 条硬编码蓝 #81B1DB、done 纯灰 → 品牌三态（进行中橙/完成暖灰米/待办米）
// - 象限：四象限默认几乎同色 → 四档暖色阶 + 赤陶橙数据点
// - 雷达/XY：网格线暖灰、曲线透明度提至 0.7；XY 默认 plotColorPalette 是淡橙奶油系
// - 事件建模：实体默认白/蓝 → 品牌五色（UI 米/命令青/事件赤陶橙/读模型金/处理器紫）
function applyDiagramPalettes(theme: 'light' | 'dark', vars: Record<string, unknown>): void {
  const cat = CATEGORICAL[theme]
  const light = theme === 'light'
  const accent = light ? '#D97757' : '#E88B6A'
  const ink = light ? '#141413' : '#F0EEE6'
  const surface = light ? '#FAF9F5' : '#141413'
  cat.forEach((c, i) => {
    vars[`pie${i + 1}`] = c
    vars[`cScale${i}`] = c
    vars[`cScaleInv${i}`] = accent
    vars[`actor${i}`] = c
    vars[`venn${i + 1}`] = c
  })
  vars.scaleLabelColor = ink
  vars.pieStrokeColor = surface
  vars.pieOuterStrokeColor = surface
  vars.pieStrokeWidth = '2px'
  vars.pieOpacity = '1'
  vars.pieSectionTextColor = light ? '#FAF9F5' : '#F0EEE6'
  vars.pieTitleTextColor = ink
  vars.pieLegendTextColor = ink
  if (light) {
    vars.taskBkgColor = '#F5F1E8'
    vars.taskBorderColor = '#B9AE97'
    vars.activeTaskBkgColor = '#D97757'
    vars.activeTaskBorderColor = '#B85C3E'
    vars.doneTaskBkgColor = '#E3DFD3'
    vars.doneTaskBorderColor = '#8A8171'
    vars.critBkgColor = '#C46540'
    vars.critBorderColor = '#8F3A28'
    vars.sectionBkgColor = '#F5F1E8'
    vars.sectionBkgColor2 = '#FAF9F5'
    vars.gridColor = '#E3DFD3'
    vars.todayLineColor = '#D97757'
    vars.quadrant1Fill = '#FAF9F5'
    vars.quadrant2Fill = '#F5F1E8'
    vars.quadrant3Fill = '#ECE8DD'
    vars.quadrant4Fill = '#F0EEE6'
    vars.quadrantPointFill = '#D97757'
    vars.radar = { graticuleColor: '#E3DFD3', curveOpacity: 0.7 }
    vars.emUiFill = '#FAF9F5'
    vars.emUiStroke = '#D97757'
    vars.emCommandFill = '#007A5B'
    vars.emCommandStroke = '#00573F'
    vars.emEventFill = '#D97757'
    vars.emEventStroke = '#8F3A28'
    vars.emReadModelFill = '#D19E3F'
    vars.emReadModelStroke = '#8A6A14'
    vars.emProcessorFill = '#8F3F7C'
    vars.emProcessorStroke = '#5E2A50'
    vars.emRelationStroke = '#8A8171'
    vars.emSwimlaneBackgroundOdd = '#F5F1E8'
    vars.emSwimlaneBackgroundStroke = '#E3DFD3'
  } else {
    vars.taskBkgColor = '#26241F'
    vars.taskBorderColor = '#8A8171'
    vars.activeTaskBkgColor = '#D47352'
    vars.activeTaskBorderColor = '#E88B6A'
    vars.doneTaskBkgColor = '#1F1D1A'
    vars.doneTaskBorderColor = '#6B6658'
    vars.critBkgColor = '#C46540'
    vars.critBorderColor = '#E88B6A'
    vars.sectionBkgColor = '#1B1A17'
    vars.sectionBkgColor2 = '#141413'
    vars.gridColor = '#3B382F'
    vars.todayLineColor = '#D47352'
    vars.quadrant1Fill = '#141413'
    vars.quadrant2Fill = '#1B1A17'
    vars.quadrant3Fill = '#26241F'
    vars.quadrant4Fill = '#201E19'
    vars.quadrantPointFill = '#D47352'
    vars.radar = { graticuleColor: '#3B382F', curveOpacity: 0.7 }
    vars.emUiFill = '#26241F'
    vars.emUiStroke = '#E88B6A'
    vars.emCommandFill = '#007A5B'
    vars.emCommandStroke = '#67C2A5'
    vars.emEventFill = '#D47352'
    vars.emEventStroke = '#E88B6A'
    vars.emReadModelFill = '#B0892C'
    vars.emReadModelStroke = '#D9B45C'
    vars.emProcessorFill = '#9A5580'
    vars.emProcessorStroke = '#C98BB2'
    vars.emRelationStroke = '#8A8171'
    vars.emSwimlaneBackgroundOdd = '#1B1A17'
    vars.emSwimlaneBackgroundStroke = '#3B382F'
  }
  // XY 图表文字与背景：backgroundColor 必须在 themeVariables 层给（背景矩形吃
  // themeConfig 与主题默认合并，config 层只管宽高压不到它）；文字字段也要显式写死——
  // 用户 themeVariables.xyChart 对象会整体替换主题计算结果，文字字段落回合并顺序
  // 错乱的推导值（实测暗色下文字 rgb(19,19,0) 不可读）
  vars.xyChart = {
    plotColorPalette: cat.join(','),
    backgroundColor: 'transparent',
    titleColor: ink,
    dataLabelColor: ink,
    legendTextColor: ink,
    xAxisTitleColor: ink,
    xAxisLabelColor: ink,
    xAxisTickColor: ink,
    xAxisLineColor: ink,
    yAxisTitleColor: ink,
    yAxisLabelColor: ink,
    yAxisTickColor: ink,
    yAxisLineColor: ink,
  }
  // 雷达标题走顶层 titleColor（base 默认 #F9FFFE 近白，亮色主题下隐形）
  vars.titleColor = ink
}

export async function hydrateMermaid(root: ParentNode, theme: 'light' | 'dark'): Promise<void> {
  const { default: mermaid } = await import('mermaid')
  // 色板先写入再 initialize（mermaid 可能快照 themeVariables，先后顺序不能反）
  applyDiagramPalettes(theme, THEME_VARIABLES[theme])
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    themeVariables: THEME_VARIABLES[theme],
    // 空间不足时保持自然尺寸、由容器横向滚动（比整体缩放到看不清更可读）
    flowchart: { curve: 'basis', useMaxWidth: false, padding: 14, nodeSpacing: 55, rankSpacing: 55 },
    sequence: { useMaxWidth: false, mirrorActors: false, boxMargin: 12, actorMargin: 60, width: 220 },
    // 桑基连线默认取节点色的彩虹渐变，改统一暖灰融入版面；节点色是 d3
    // schemeTableau10 硬编码（svg 无类名，CSS 无法安全定向），暂保留
    sankey: { linkColor: theme === 'light' ? '#C9BFA8' : '#4A443C' },
  })
  // brief 的 rootNode 选项在 mermaid 公开 API（v10~v13）中并不存在；等价语义：nodes 直接限定在
  // root 内查找（nodes 设置后 querySelector 被忽略），避免误染整篇文档。
  await mermaid.run({ nodes: root.querySelectorAll<HTMLElement>('.mermaid') })
}
