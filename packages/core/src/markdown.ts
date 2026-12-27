import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'
import { sanitizeHtml } from './sanitize'
import { applyCodeHighlighting } from './highlight'

export interface RenderEnv {
  baseUrl?: string                                             // 相对路径解析基准
  resolveAssetPath?: (ref: string, baseUrl: string) => string  // 图片 src 钩子，可返回占位符
  resolveLink?: (ref: string, baseUrl: string) => string       // 链接 href 钩子
}

export function createMd(): MarkdownIt {
  const md = new MarkdownIt({ html: true, linkify: true, typographer: false })
  md.use(taskLists)
  applyCodeHighlighting(md)
  // 渲染输出统一过 DOMPurify 消毒：先原 render，再 sanitize 返回
  const rawRender = md.render.bind(md)
  md.render = (src: string, env?: any) => sanitizeHtml(rawRender(src, env))
  return md
}
