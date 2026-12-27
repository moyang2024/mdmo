import MarkdownIt, { type Token } from 'markdown-it'
import taskLists from 'markdown-it-task-lists'

export interface RenderEnv {
  baseUrl?: string                                             // 相对路径解析基准
  resolveAssetPath?: (ref: string, baseUrl: string) => string  // 图片 src 钩子，可返回占位符
  resolveLink?: (ref: string, baseUrl: string) => string       // 链接 href 钩子
}

export function createMd(): MarkdownIt {
  const md = new MarkdownIt({ html: true, linkify: true, typographer: false })
  md.use(taskLists)
  // markdown-it 原生把 ~~x~~ 渲染为 <s>；按 GFM 规范改写为 <del>。
  md.core.ruler.push('gfm_strikethrough_del', (state) => {
    const retag = (tokens: Token[]): void => {
      for (const t of tokens) {
        if (t.type === 'inline' && t.children) {
          retag(t.children)
        } else if (t.type === 's_open' || t.type === 's_close') {
          t.tag = 'del'
        }
      }
    }
    retag(state.tokens)
  })
  return md
}
