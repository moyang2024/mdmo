// mermaid 异步水合：core 渲染管线只产出占位 <pre class="mermaid">（见 highlight.ts fence 分流），
// 宿主把 DOM 插入页面后调用 hydrateMermaid，由 mermaid 把占位替换为 SVG。
// mermaid 全量包体大：只在真正水合时动态 import，core 的静态使用方（Chrome MV3 service worker
// 里只 render 不水合等场景）不被迫加载 mermaid。本模块严禁顶层静态 import('mermaid')。

// 主题变量采用墨阳 MD 主题色（暖米色底 / 暖炭黑文字 / 赤陶橙强调色）。
// 节点/子图/参与者填充用同色系暖底 + 赤陶橙描边，连线用暖灰保证明暗两套均可见；
// useMaxWidth 关闭（紧凑空间横向滚动而非缩成不可读的一小条，见 theme.css .mermaid 容器）。
const THEME_VARIABLES: Record<'light' | 'dark', Record<string, string>> = {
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

// 把分类板按槽位写进主题变量：pieN 吃同一套色（切片描边=表面色，形成 2px 间隙）；
// cScaleN 为时间线/旅程分区填充，cScaleInvN 是分区下划线描边（统一赤陶橙，
// 替代默认的反色推导——正是它给出突兀的蓝线）；分区文字统一用正文色。
function applyCategorical(theme: 'light' | 'dark', vars: Record<string, string>): void {
  const accent = theme === 'light' ? '#D97757' : '#E88B6A'
  const ink = theme === 'light' ? '#141413' : '#F0EEE6'
  const surface = theme === 'light' ? '#FAF9F5' : '#141413'
  CATEGORICAL[theme].forEach((c, i) => {
    vars[`pie${i + 1}`] = c
    vars[`cScale${i}`] = c
    vars[`cScaleInv${i}`] = accent
  })
  vars.scaleLabelColor = ink
  vars.pieStrokeColor = surface
  vars.pieOuterStrokeColor = surface
  vars.pieStrokeWidth = '2px'
  vars.pieOpacity = '1'
  vars.pieSectionTextColor = theme === 'light' ? '#FAF9F5' : '#F0EEE6'
  vars.pieTitleTextColor = ink
  vars.pieLegendTextColor = ink
}

export async function hydrateMermaid(root: ParentNode, theme: 'light' | 'dark'): Promise<void> {
  const { default: mermaid } = await import('mermaid')
  // 分类板先写入再 initialize（mermaid 可能快照 themeVariables，先后顺序不能反）
  applyCategorical(theme, THEME_VARIABLES[theme])
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    themeVariables: THEME_VARIABLES[theme],
    // 空间不足时保持自然尺寸、由容器横向滚动（比整体缩放到看不清更可读）
    flowchart: { curve: 'basis', useMaxWidth: false, padding: 14, nodeSpacing: 55, rankSpacing: 55 },
    sequence: { useMaxWidth: false, mirrorActors: false, boxMargin: 12, actorMargin: 60, width: 220 },
  })
  // brief 的 rootNode 选项在 mermaid 公开 API（v10~v13）中并不存在；等价语义：nodes 直接限定在
  // root 内查找（nodes 设置后 querySelector 被忽略），避免误染整篇文档。
  await mermaid.run({ nodes: root.querySelectorAll<HTMLElement>('.mermaid') })
}
