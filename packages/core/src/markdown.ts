import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'
import texmath from 'markdown-it-texmath'
import katex from 'katex'
import { sanitizeHtml } from './sanitize'
import { applyCodeHighlighting } from './highlight'

export interface RenderEnv {
  baseUrl?: string                                             // 相对路径解析基准
  resolveAssetPath?: (ref: string, baseUrl: string) => string  // 图片 src 钩子，可返回占位符
  resolveLink?: (ref: string, baseUrl: string) => string       // 链接 href 钩子
}

// 内部 md 链接判定（简报逐字）：ref 以 .md/.markdown 结尾且非 http/https 外链
const MD_LINK_RE = /\.(?:md|markdown)$/
const HTTP_RE = /^https?:\/\//i

// 仅为目标情形改写属性，其余回落 markdown-it 默认渲染，不扰动其他 token 流
function applyAssetLinkRules(md: MarkdownIt): void {
  // markdown-it 构造时已把 default_rules 拷入 rules.image（含 alt 属性回填），先捕获再覆写
  const defaultImage = md.renderer.rules.image

  // 图片：src = env.resolveAssetPath?.(ref, baseUrl) ?? new URL(ref, baseUrl).href；无 baseUrl 保持原 ref
  const renderImage: NonNullable<typeof md.renderer.rules.image> = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    const i = token.attrIndex('src')
    if (i >= 0 && token.attrs) {
      const ref = token.attrs[i][1]
      const baseUrl: string | undefined = env?.baseUrl
      let src = env?.resolveAssetPath?.(ref, baseUrl)
      if (src === undefined) {
        // new URL 无 baseUrl 会抛错，必须先判 baseUrl 存在才构造绝对 URL
        src = baseUrl ? new URL(ref, baseUrl).href : ref
      }
      token.attrs[i][1] = src
    }
    return defaultImage ? defaultImage(tokens, idx, options, env, self) : self.renderToken(tokens, idx, options)
  }
  md.renderer.rules.image = renderImage

  // 链接：内部 md 链接改写 href + data-mdmo-href；外链加 target/rel；其余原样
  const renderLinkOpen: NonNullable<typeof md.renderer.rules.link_open> = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    const i = token.attrIndex('href')
    if (i >= 0 && token.attrs) {
      const ref = token.attrs[i][1]
      const baseUrl: string | undefined = env?.baseUrl
      if (HTTP_RE.test(ref)) {
        // 外链新开页；不加 data 属性
        if (token.attrIndex('target') < 0) token.attrPush(['target', '_blank'])
        if (token.attrIndex('rel') < 0) token.attrPush(['rel', 'noopener'])
      } else if (MD_LINK_RE.test(ref)) {
        // href = env.resolveLink?.(ref, baseUrl) ?? 绝对 URL；无 baseUrl 且无钩子时保持原 ref
        token.attrs[i][1] = env?.resolveLink?.(ref, baseUrl) ?? (baseUrl ? new URL(ref, baseUrl).href : ref)
        if (token.attrIndex('data-mdmo-href') < 0) token.attrPush(['data-mdmo-href', ref])
      }
      // 其余（页内锚点、mailto:、其他扩展名等）不改写
    }
    return self.renderToken(tokens, idx, options)
  }
  md.renderer.rules.link_open = renderLinkOpen
}

export function createMd(): MarkdownIt {
  const md = new MarkdownIt({ html: true, linkify: true, typographer: false })
  md.use(taskLists)
  // 数学公式：texmath dollars 定界 + KaTeX 引擎；throwOnError=false 使非法公式降级渲染而不抛错
  md.use(texmath, { engine: katex, delimiters: 'dollars', katexOptions: { throwOnError: false } })
  applyCodeHighlighting(md)
  applyAssetLinkRules(md)
  // 渲染输出统一过 DOMPurify 消毒：先原 render，再 sanitize 返回
  const rawRender = md.render.bind(md)
  md.render = (src: string, env?: any) => sanitizeHtml(rawRender(src, env))
  return md
}
