// mdmo 渲染内核公共 API（简报逐字）——两个宿主只依赖本文件。
import './theme.css'
import './code.css'
import 'katex/dist/katex.min.css'
import { createMd, type RenderEnv } from './markdown'
import { buildToc, type HeadingRef, type TocItem } from './toc'

export type { TocItem }

export interface RenderResult {
  html: string
  toc: TocItem[]
}

// 一次渲染 = createMd（含 anchor 收集 TOC 行）→ sanitize 包裹 → 树化 TOC。
// 每次调用新建 md 实例与收集数组：TOC 状态天然按次隔离，无跨渲染残留。
export function renderMarkdown(src: string, env?: RenderEnv): RenderResult {
  const headings: HeadingRef[] = []
  const md = createMd(headings)
  // 浅拷贝 env：markdown-it-anchor 的同名去重状态写在 env.markdownItAnchor 下，
  // 拷贝可避免宿主复用同一 env 对象时把上一次渲染的去重状态带进来。
  const html = md.render(src, { ...(env ?? {}) })
  return { html, toc: buildToc(headings) }
}

export { hydrateMermaid } from './mermaid'
export { decodeText } from './decode'
export { applyTheme, createTocPanel, enhanceCodeBlocks, enhanceDiagrams, openDiagramLightbox, openEchartsLightbox } from './shell'
export { mountAnnotate } from './annotate'
export { hydrateEcharts, type EchartsAssets, type EchartsFigure } from './echarts'
