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
