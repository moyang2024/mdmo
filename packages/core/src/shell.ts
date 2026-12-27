// 宿主壳层（无框架，Chrome / VSCode WebView 共用）：
//   applyTheme —— 把主题写入 <html data-theme>，auto 模式经 matchMedia 监听系统切换；
//   createTocPanel —— 可折叠目录面板 DOM。
// CSS 变量双通道见 theme.css：data-theme="light|dark" 显式通道 + prefers-color-scheme 自动通道。
import type { TocItem } from './toc'

export type ThemeMode = 'light' | 'dark' | 'auto'

// 当前 auto 监听的解除器：再次 applyTheme 时先解除，避免重复监听堆积
let detachAuto: (() => void) | null = null

export function applyTheme(doc: Document, theme: ThemeMode): void {
  detachAuto?.()
  detachAuto = null
  const root = doc.documentElement

  if (theme !== 'auto') {
    root.setAttribute('data-theme', theme)
    return
  }

  // auto：解析系统偏好并监听切换。无 matchMedia 的环境回退 data-theme="auto"，
  // 交给 theme.css 的 prefers-color-scheme 通道解析（行为等价，仅少了实时跟随）。
  const mq = doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)')
  if (!mq) {
    root.setAttribute('data-theme', 'auto')
    return
  }
  const sync = () => root.setAttribute('data-theme', mq.matches ? 'dark' : 'light')
  sync()
  mq.addEventListener('change', sync)
  detachAuto = () => mq.removeEventListener('change', sync)
}

// 悬浮折叠面板结构：<nav class="mdmo-toc"> [button 切换] + [ul 嵌套列表（锚点跳转）]，
// 位置由 theme.css 固定在右下角（终审跟进 #4）；折叠态由 nav 的 mdmo-toc--collapsed
// class 表达（CSS 控制显隐），aria-expanded 同步；默认折叠——浮层不遮挡正文。
export function createTocPanel(toc: readonly TocItem[]): HTMLElement {
  const nav = document.createElement('nav')
  nav.className = 'mdmo-toc mdmo-toc--collapsed'

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'mdmo-toc__toggle'
  button.setAttribute('aria-expanded', 'false')
  button.textContent = '目录'

  const list = document.createElement('ul')
  list.className = 'mdmo-toc__list'
  const appendItems = (items: readonly TocItem[], parent: HTMLElement): void => {
    for (const item of items) {
      const li = document.createElement('li')
      li.className = `mdmo-toc__item mdmo-toc__item--h${item.level}`
      const link = document.createElement('a')
      link.href = `#${item.id}`
      link.textContent = item.text
      li.appendChild(link)
      if (item.children.length > 0) {
        const sub = document.createElement('ul')
        appendItems(item.children, sub)
        li.appendChild(sub)
      }
      parent.appendChild(li)
    }
  }
  appendItems(toc, list)

  button.addEventListener('click', () => {
    const collapsed = nav.classList.toggle('mdmo-toc--collapsed')
    button.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
  })

  nav.appendChild(button)
  nav.appendChild(list)
  return nav
}

// 代码块增强（终审后跟进）：给 pre.mdmo-code 包头部条——语言标签（来自 language-xxx class，
// 无语言标 text）+ 复制按钮。渲染 HTML 保持纯净（快照与消毒面不动），交互在宿主把 DOM
// 插入页面后由本函数补齐；幂等（closest 守卫），重复调用不重复包裹。
export function enhanceCodeBlocks(root: ParentNode): void {
  const pres = root.querySelectorAll('pre.mdmo-code')
  for (const pre of Array.from(pres)) {
    if (pre.closest('.mdmo-code-block')) continue
    const code = pre.querySelector('code')
    const langMatch = /language-([\w+#.-]+)/.exec(code?.className ?? '')
    const lang = langMatch ? langMatch[1] : 'text'

    const bar = document.createElement('div')
    bar.className = 'mdmo-code__bar'
    const label = document.createElement('span')
    label.className = 'mdmo-code__lang'
    label.textContent = lang
    const copy = document.createElement('button')
    copy.type = 'button'
    copy.className = 'mdmo-code__copy'
    copy.textContent = '复制'
    copy.addEventListener('click', () => {
      // code 文本自带末尾换行（markdown-it 块级输出），复制时去掉
      void copyText((code?.textContent ?? '').replace(/\n$/, ''), copy)
    })
    bar.append(label, copy)

    const block = document.createElement('figure')
    block.className = 'mdmo-code-block'
    pre.replaceWith(block)
    block.append(bar, pre)
  }
}

// Clipboard API 优先（安全上下文 + 用户手势）；不可用或失败降级隐藏 textarea + execCommand
async function copyText(text: string, button: HTMLButtonElement): Promise<void> {
  try {
    const clip = (globalThis as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } }).navigator
      ?.clipboard
    if (clip?.writeText) {
      await clip.writeText(text)
    } else {
      legacyCopy(text)
    }
    button.textContent = '已复制'
  } catch {
    try {
      legacyCopy(text)
      button.textContent = '已复制'
    } catch {
      button.textContent = '复制失败'
    }
  }
  setTimeout(() => {
    button.textContent = '复制'
  }, 1500)
}

function legacyCopy(text: string): void {
  const ta = document.createElement('textarea')
  ta.className = 'mdmo-copy-fallback'
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  const ok = document.execCommand('copy')
  ta.remove()
  if (!ok) throw new Error('execCommand copy failed')
}
