import MarkdownIt from 'markdown-it'
import hljs from 'highlight.js/lib/common'

// 选型落档（spec 要求）：highlight.js 同步渲染、体积小于 Shiki、无异步初始化，
// 利于未来内嵌所见即所得编辑器时复用同一渲染管线。
// 从 highlight.js/lib/common 注册（常用语言子集）以控制体积。
// 无语言 / 未知语言不走 highlightAuto（结果不确定），直接降级为转义文本。

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// 纯函数：有语言且 hljs 命中 → 高亮 span；否则返回转义文本（无任何 span）
export function highlightCode(code: string, lang: string): string {
  if (lang && hljs.getLanguage(lang)) {
    try {
      return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value
    } catch {
      // 高亮异常时降级为转义文本
    }
  }
  return escapeHtml(code)
}

// fence 输出固定为 <pre class="mdmo-code"><code class="hljs language-<lang>">…</code></pre>
export function applyCodeHighlighting(md: MarkdownIt): void {
  md.set({ highlight: (code: string, lang: string) => highlightCode(code, lang) })

  // 规则类型从实例推导（@types/markdown-it 的命名空间访问在此配置下不可用）
  const renderFence: NonNullable<typeof md.renderer.rules.fence> = (tokens, idx, options, _env, _self) => {
    const token = tokens[idx]
    const info = token.info ? md.utils.unescapeAll(token.info).trim() : ''
    const langName = info ? info.split(/\s+/)[0] : ''
    // echarts 围栏不走高亮：占位（源码转义 + data-height 合同），由 hydrateEcharts 替换为沙箱 iframe。
    // info 首词命中（mermaid 是整串严格相等；echarts 要支持 height= meta）。
    // 高度合同：\d+ 命中即 clamp [80,4000]（height=0 → 80）；无数字命中（缺失/非法）回退 360
    const metaWords = info.split(/\s+/)
    if (metaWords[0] === 'echarts') {
      const hm = /\bheight=(\d+)\b/.exec(info)
      const h = hm ? Math.min(4000, Math.max(80, Number(hm[1]))) : 360
      return `<pre class="echarts" data-height="${h}">${escapeHtml(token.content)}</pre>\n`
    }
    // mermaid 围栏不走高亮：先于高亮判断输出占位（源码转义），由 hydrateMermaid 异步替换为 SVG
    if (info === 'mermaid') {
      return `<pre class="mermaid">${escapeHtml(token.content)}</pre>\n`
    }
    const highlighted =
      (options.highlight && options.highlight(token.content, langName, '')) ||
      escapeHtml(token.content)
    // langName 已 trim 且取首个空白分隔词，仍做实体转义以防 info 残留危险字符
    const langClass = langName ? ` language-${escapeHtml(langName)}` : ''
    return `<pre class="mdmo-code"><code class="hljs${langClass}">${highlighted}</code></pre>\n`
  }
  md.renderer.rules.fence = renderFence

  // 缩进代码块与 fence 同一视觉契约：无语言信息 → hljs 容器 + 转义文本（终审跟进 #2）
  md.renderer.rules.code_block = (tokens, idx) => {
    return `<pre class="mdmo-code"><code class="hljs">${escapeHtml(tokens[idx].content)}</code></pre>\n`
  }
}
