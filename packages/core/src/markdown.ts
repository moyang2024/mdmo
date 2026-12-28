import MarkdownIt from 'markdown-it'
import taskLists from 'markdown-it-task-lists'
import texmath from 'markdown-it-texmath'
import katex from 'katex'
import anchor from 'markdown-it-anchor'
import { sanitizeHtml } from './sanitize'
import { extractFrontmatter, renderFrontmatterTable } from './frontmatter'
import { applyCodeHighlighting } from './highlight'
import { slugify, type HeadingRef } from './toc'

export interface RenderEnv {
  baseUrl?: string                                             // 相对路径解析基准
  resolveAssetPath?: (ref: string, baseUrl: string) => string  // 图片 src 钩子，可返回占位符
  resolveLink?: (ref: string, baseUrl: string) => string       // 链接 href 钩子
}

// 内部 md 链接判定（简报逐字）：ref 以 .md/.markdown 结尾且非 http/https 外链
const MD_LINK_RE = /\.(?:md|markdown)$/
const HTTP_RE = /^https?:\/\//i

// new URL 对病态 ref（如 //[bad/x.md）会抛 TypeError 使整次 render 崩溃；
// 解析失败一律回退原 ref（href/src 保持原样），渲染绝不抛（Task 9 必做修复）
function safeUrl(ref: string, baseUrl: string | undefined): string {
  if (!baseUrl) return ref
  try {
    return new URL(ref, baseUrl).href
  } catch {
    return ref
  }
}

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
        src = safeUrl(ref, baseUrl)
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
        token.attrs[i][1] = env?.resolveLink?.(ref, baseUrl) ?? safeUrl(ref, baseUrl)
        if (token.attrIndex('data-mdmo-href') < 0) token.attrPush(['data-mdmo-href', ref])
      }
      // 其余（页内锚点、mailto:、其他扩展名等）不改写
    }
    return self.renderToken(tokens, idx, options)
  }
  md.renderer.rules.link_open = renderLinkOpen

  // 裸 HTML <img>：与 markdown 图片规则同一资产解析契约（终审跟进 #3）——
  // 只改写 src 属性值，标签与其余属性原样保留；非 img 的原始 HTML 原样输出。
  // 注意 <img> 独占一行会落为 html_block，两条规则都要接管。
  const IMG_SRC_RE = /<img\b[^>]*?\bsrc=(?:"([^"]*)"|'([^']*)')/gi
  const rewriteRawImgSrcs = (content: string, env?: RenderEnv): string => {
    if (!/<img\b/i.test(content)) return content
    const baseUrl: string | undefined = env?.baseUrl
    return content.replace(IMG_SRC_RE, (match, dq?: string, sq?: string) => {
      const ref = dq !== undefined ? dq : (sq !== undefined ? sq : '')
      const quote = dq !== undefined ? '"' : "'"
      const hook = env?.resolveAssetPath
      const resolved = (hook && baseUrl !== undefined ? hook(ref, baseUrl) : undefined) ?? safeUrl(ref, baseUrl)
      // 匹配串尾部恰为 引号+ref+引号（ref 不含其自身引号），保留前缀只换尾部
      return match.slice(0, match.length - ref.length - 2) + quote + md.utils.escapeHtml(resolved) + quote
    })
  }
  md.renderer.rules.html_inline = (tokens, idx, _options, env) => {
    tokens[idx].content = rewriteRawImgSrcs(tokens[idx].content, env)
    return tokens[idx].content
  }
  md.renderer.rules.html_block = (tokens, idx, _options, env) => {
    tokens[idx].content = rewriteRawImgSrcs(tokens[idx].content, env)
    return tokens[idx].content
  }
}

export function createMd(headings?: HeadingRef[]): MarkdownIt {
  const md = new MarkdownIt({ html: true, linkify: true, typographer: false })
  md.use(taskLists)
  // 数学公式：texmath dollars 定界 + KaTeX 引擎；throwOnError=false 使非法公式降级渲染而不抛错
  md.use(texmath, { engine: katex, delimiters: 'dollars', katexOptions: { throwOnError: false } })
  // 标题锚点：slug 由 toc.ts 的 slugify 生成，同名去重计数交给 anchor（uniqueSlugStartIndex: 1
  // → 第二个同名标题追加 `-1` 后缀）；failOnNonUnique 必须关闭——默认 true 会让重名标题抛错，
  // 违反「渲染绝不抛」；tabIndex:false 不写 tabindex（键盘可达性由宿主决定）；
  // callback 顺路收集 TOC 行（info.title 已剥离内联标记，只留纯文本）。
  md.use(anchor, {
    slugify,
    uniqueSlugStartIndex: 1,
    failOnNonUnique: false,
    tabIndex: false,
    callback: (token, info) => headings?.push({ level: Number(token.tag.slice(1)), text: info.title, id: info.slug }),
  })
  // anchor v10 无条件读写 state.env.markdownItAnchor，而 md.parse(src) 不传 env 时 state.env
  // 为 undefined 会直接崩——前置核心规则兜底初始化，保证裸 parse（如位置映射钉住测试）可用
  md.core.ruler.before('anchor', 'mdmo_anchor_env', state => {
    if (!state.env) state.env = {}
    if (!state.env.markdownItAnchor) state.env.markdownItAnchor = {}
  })
  applyCodeHighlighting(md)
  applyAssetLinkRules(md)
  // 渲染输出统一过 DOMPurify 消毒：先原 render，再 sanitize 返回；renderInline 同样包裹（Task 3 派发指针）
  const rawRender = md.render.bind(md)
  // frontmatter:文档开头合法 YAML 提取渲染为元数据表(mdmo-fm),与正文拼接后一次消毒;
  // 无 frontmatter 或病态解析失败 → 原样渲染(现状两条 hr + 原文),绝不抛
  md.render = (src: string, env?: any) => {
    const fm = extractFrontmatter(src)
    const html = fm ? renderFrontmatterTable(fm.data) + rawRender(fm.body, env) : rawRender(src, env)
    return sanitizeHtml(html)
  }
  const rawRenderInline = md.renderInline.bind(md)
  md.renderInline = (src: string, env?: any) => sanitizeHtml(rawRenderInline(src, env))
  return md
}
