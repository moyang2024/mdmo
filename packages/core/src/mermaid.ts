// mermaid 异步水合：core 渲染管线只产出占位 <pre class="mermaid">（见 highlight.ts fence 分流），
// 宿主把 DOM 插入页面后调用 hydrateMermaid，由 mermaid 把占位替换为 SVG。
// mermaid 全量包体大：只在真正水合时动态 import，core 的静态使用方（Chrome MV3 service worker
// 里只 render 不水合等场景）不被迫加载 mermaid。本模块严禁顶层静态 import('mermaid')。

// 主题变量按 docs 设计文档色系（Claude Code 官网风格：暖米色底 / 暖炭黑文字 / 赤陶橙强调色），
// lineColor 选用同色系中性灰以保证明暗两套下连线均可见。
const THEME_VARIABLES: Record<
  'light' | 'dark',
  { background: string; primaryTextColor: string; lineColor: string }
> = {
  light: { background: '#FAF9F5', primaryTextColor: '#141413', lineColor: '#6B6658' },
  dark: { background: '#141413', primaryTextColor: '#F0EEE6', lineColor: '#A8A29E' },
}

export async function hydrateMermaid(root: ParentNode, theme: 'light' | 'dark'): Promise<void> {
  const { default: mermaid } = await import('mermaid')
  const { background, primaryTextColor, lineColor } = THEME_VARIABLES[theme]
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    themeVariables: { background, primaryColor: '#D97757', primaryTextColor, lineColor },
  })
  // brief 的 rootNode 选项在 mermaid 公开 API（v10~v13）中并不存在；等价语义：nodes 直接限定在
  // root 内查找（nodes 设置后 querySelector 被忽略），避免误染整篇文档。
  await mermaid.run({ nodes: root.querySelectorAll<HTMLElement>('.mermaid') })
}
