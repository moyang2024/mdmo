// mermaid 异步水合：core 渲染管线只产出占位 <pre class="mermaid">（见 highlight.ts fence 分流），
// 宿主把 DOM 插入页面后调用 hydrateMermaid，由 mermaid 把占位替换为 SVG。
// mermaid 全量包体大：只在真正水合时动态 import，core 的静态使用方（Chrome MV3 service worker
// 里只 render 不水合等场景）不被迫加载 mermaid。本模块严禁顶层静态 import('mermaid')。

import { CATEGORICAL } from './palette'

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
    // 自动编号圆底是橙色 activationBkgColor，深色文字对比不足，改浅字
    sequenceNumberColor: '#FAF9F5',
    edgeLabelBackground: '#26241F',
    // ER 实体属性行斑马纹：不覆写时 base 主题从 mainBkg 推导偏白，暗色下刺眼
    rowOdd: '#141413',
    rowEven: '#2E2B25',
    fontFamily: "'Segoe UI', system-ui, 'PingFang SC', 'Microsoft YaHei', sans-serif",
    fontSize: '15px',
  },
}

// 分类色板已抽到 palette.ts 共享层（echarts 通道复用），纪律说明见彼处注释。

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
    // 铁路图家族：默认 terminalFill 淡黄 #FFFFC0 + 文字色解析飘移，暗色下浅底浅字不可读
    vars.railroad = {
      terminalFill: '#FFF8DC',
      terminalStroke: '#B9AE97',
      terminalTextColor: '#141413',
      nonTerminalFill: '#F5F1E8',
      nonTerminalStroke: '#D97757',
      nonTerminalTextColor: '#141413',
      lineColor: '#8A8171',
      markerFill: '#8A8171',
      ruleNameColor: '#141413',
      commentFill: '#F5F1E8',
      commentStroke: '#8A8171',
      commentTextColor: '#141413',
      specialFill: '#F5F1E8',
      specialStroke: '#D97757',
    }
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
    vars.railroad = {
      terminalFill: '#26241F',
      terminalStroke: '#8A8171',
      terminalTextColor: '#F0EEE6',
      nonTerminalFill: '#26241F',
      nonTerminalStroke: '#D97757',
      nonTerminalTextColor: '#F0EEE6',
      lineColor: '#8A8171',
      markerFill: '#8A8171',
      ruleNameColor: '#F0EEE6',
      commentFill: '#1F1D1A',
      commentStroke: '#8A8171',
      commentTextColor: '#F0EEE6',
      specialFill: '#26241F',
      specialStroke: '#D97757',
    }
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
  // Cynefin：五域底色默认是柔和浅色（暗色下白字压浅底不可读），暗色给同色相深底；
  // 文字/标签/边界线显式跟主题走
  if (light) {
    vars.cynefin = {
      textColor: '#141413',
      labelColor: '#141413',
      boundaryColor: '#8A8171',
      cliffColor: '#B85C3E',
      arrowColor: '#8A8171',
    }
  } else {
    vars.cynefin = {
      complexBg: '#1E2B24',
      complicatedBg: '#1E2632',
      chaoticBg: '#33221C',
      clearBg: '#2E2A1E',
      confusionBg: '#272032',
      textColor: '#F0EEE6',
      labelColor: '#F0EEE6',
      boundaryColor: '#8A8171',
      cliffColor: '#D47352',
      arrowColor: '#8A8171',
    }
  }
  // Wardley：节点标签等部分文字硬编码 #000/#222（主题键只覆盖轴/阶段/注记），
  // 显式给一套能压住硬编码的字段；残余黑字由 theme.css 类选择器兜底
  if (light) {
    vars.wardley = {
      backgroundColor: '#FAF9F5',
      axisColor: '#8A8171',
      axisTextColor: '#141413',
      componentFill: '#F0EEE6',
      componentStroke: '#D97757',
      componentLabelColor: '#141413',
      linkStroke: '#8A8171',
      evolutionStroke: '#B85C3E',
      annotationStroke: '#8A8171',
      annotationTextColor: '#141413',
      annotationFill: '#FAF9F5',
    }
    // Git 图：分支线/提交环用分类板（默认从 primaryColor 色相旋转得土橄榄色）
    cat.forEach((c, i) => {
      vars[`git${i}`] = c
      vars[`gitInv${i}`] = ink
    })
    vars.branchLabelColor = '#FAF9F5'
    vars.commitLabelColor = '#141413'
    vars.commitLabelBackground = '#FAF9F5'
    vars.tagLabelColor = '#141413'
    vars.tagLabelBackground = '#F5F1E8'
    vars.tagLabelBorder = '#B9AE97'
    // 架构图：服务框/分组框默认 #777/#000 黑灰系
    vars.archEdgeColor = '#8A8171'
    vars.archEdgeArrowColor = '#8A8171'
    vars.archGroupBorderColor = '#D97757'
    vars.archGroupBorderWidth = '1.5px'
    // 树视图：labelColor/lineColor 默认 black（暗色不可读），描述/图标默认蓝灰绿
    vars.treeView = {
      labelColor: '#141413',
      lineColor: '#E3DFD3',
      iconColor: '#8A8171',
      descriptionColor: '#8A8171',
    }
  } else {
    vars.wardley = {
      backgroundColor: '#141413',
      axisColor: '#8A8171',
      axisTextColor: '#F0EEE6',
      componentFill: '#26241F',
      componentStroke: '#8A8171',
      componentLabelColor: '#F0EEE6',
      linkStroke: '#8A8171',
      evolutionStroke: '#D47352',
      annotationStroke: '#8A8171',
      annotationTextColor: '#F0EEE6',
      annotationFill: '#141413',
    }
    cat.forEach((c, i) => {
      vars[`git${i}`] = c
      vars[`gitInv${i}`] = ink
    })
    vars.branchLabelColor = '#F0EEE6'
    vars.commitLabelColor = '#F0EEE6'
    vars.commitLabelBackground = '#26241F'
    vars.tagLabelColor = '#F0EEE6'
    vars.tagLabelBackground = '#1F1D1A'
    vars.tagLabelBorder = '#8A8171'
    vars.archEdgeColor = '#8A8171'
    vars.archEdgeArrowColor = '#8A8171'
    vars.archGroupBorderColor = '#D97757'
    vars.archGroupBorderWidth = '1.5px'
    vars.treeView = {
      labelColor: '#F0EEE6',
      lineColor: '#3B382F',
      iconColor: '#A8A29E',
      descriptionColor: '#A8A29E',
    }
  }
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
    // 甘特默认按日打刻度，窄面板（VSCode 预览 ~700px）下日期标签互相挤压成
    // 「12-2012-21」串——隔日刻度对常见周/月跨度都合适；单位须全称 day（正则
    // ^([1-9]\d*)(...|day|week|month)$），文档可用 tickInterval 指令自调
    gantt: { tickInterval: '2day' },
    sequence: { useMaxWidth: false, mirrorActors: false, boxMargin: 12, actorMargin: 60, width: 220 },
    // 桑基连线默认取节点色的彩虹渐变，改统一暖灰融入版面；节点色是 d3
    // schemeTableau10 硬编码（svg 无类名，CSS 无法安全定向），暂保留
    sankey: { linkColor: theme === 'light' ? '#C9BFA8' : '#4A443C' },
    // C4 元素填色走 config（person/system/external 各自带 bg/border 键）：
    // 默认是 Structurizr 蓝灰系，全部换成品牌暖色；external 用灰阶表达「外部」
    c4: theme === 'light'
      ? {
          person_bg_color: '#D97757',
          person_border_color: '#B85C3E',
          external_person_bg_color: '#8A8171',
          external_person_border_color: '#6B6658',
          system_bg_color: '#D97757',
          system_border_color: '#B85C3E',
          external_system_bg_color: '#8A8171',
          external_system_border_color: '#6B6658',
          system_db_bg_color: '#C46540',
          system_db_border_color: '#8F3A28',
          system_queue_bg_color: '#007A5B',
          system_queue_border_color: '#00573F',
          container_bg_color: '#E08B6D',
          container_border_color: '#B85C3E',
          external_container_bg_color: '#8A8171',
          external_container_border_color: '#6B6658',
          component_bg_color: '#C46540',
          component_border_color: '#8F3A28',
          external_component_bg_color: '#8A8171',
          external_component_border_color: '#6B6658',
        }
      : {
          person_bg_color: '#D47352',
          person_border_color: '#E88B6A',
          external_person_bg_color: '#4A443C',
          external_person_border_color: '#8A8171',
          system_bg_color: '#D47352',
          system_border_color: '#E88B6A',
          external_system_bg_color: '#4A443C',
          external_system_border_color: '#8A8171',
          system_db_bg_color: '#007A5B',
          system_db_border_color: '#67C2A5',
          system_queue_bg_color: '#3568A0',
          system_queue_border_color: '#8FA8CC',
          container_bg_color: '#B85C3E',
          container_border_color: '#D47352',
          external_container_bg_color: '#4A443C',
          external_container_border_color: '#8A8171',
          component_bg_color: '#8F3F7C',
          component_border_color: '#C98BB2',
          external_component_bg_color: '#4A443C',
          external_component_border_color: '#8A8171',
        },
  })
  // brief 的 rootNode 选项在 mermaid 公开 API（v10~v13）中并不存在；等价语义：nodes 直接限定在
  // root 内查找（nodes 设置后 querySelector 被忽略），避免误染整篇文档。
  await mermaid.run({ nodes: root.querySelectorAll<HTMLElement>('.mermaid') })
  // C4 关系/边界标签硬编码 #444444（元素无类名、主题变量覆盖不到），暗色下 1.9:1
  // 不可读——水合后按计算色把命中文字替换为主题次级色。以 svg 内存在 .c4-shape
  // 识别 C4 图，避免误伤其他图型的同色文字
  if (theme === 'dark') {
    root.querySelectorAll('svg').forEach((svg) => {
      if (!svg.querySelector('.c4-shape')) return
      svg.querySelectorAll<SVGElement>('text').forEach((t) => {
        if (getComputedStyle(t).fill === 'rgb(68, 68, 68)') t.style.fill = '#A8A29E'
      })
    })
  }
  // 边线标签置顶：泳道等紧凑布局里标签坐标落在短边中点，会被后绘制的节点盖住
  // （「需改码」式截断）。SVG 按文档顺序绘制，把边线标签容器挪到 svg 末尾即最上层
  root.querySelectorAll('svg').forEach((svg) => {
    svg.querySelectorAll('g.edgeLabels').forEach((g) => svg.append(g))
  })
}
