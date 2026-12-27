// mermaid 异步水合：core 渲染管线只产出占位 <pre class="mermaid">（见 highlight.ts fence 分流），
// 宿主把 DOM 插入页面后调用 hydrateMermaid，由 mermaid 把占位替换为 SVG。
// mermaid 全量包体大：只在真正水合时动态 import，core 的静态使用方（Chrome MV3 service worker
// 里只 render 不水合等场景）不被迫加载 mermaid。本模块严禁顶层静态 import('mermaid')。

// 主题变量按 docs 设计文档色系（Claude Code 官网风格：暖米色底 / 暖炭黑文字 / 赤陶橙强调色）。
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
    fontFamily: "'Segoe UI', system-ui, 'PingFang SC', 'Microsoft YaHei', sans-serif",
    fontSize: '15px',
  },
}

export async function hydrateMermaid(root: ParentNode, theme: 'light' | 'dark'): Promise<void> {
  const { default: mermaid } = await import('mermaid')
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
