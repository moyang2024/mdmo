/**
 * popup 逻辑（权限引导双通道之二，常驻状态检查）。
 * 状态行 = chrome.extension.isAllowedFileSchemeAccess() 结果：
 *   未开启 → 橙点 + 「打开引导页」按钮（打开 dist 里的 guide.html）；
 *   已开启 → 绿点 + 「在当前页试用」提示。
 * 只读：只调用 isAllowedFileSchemeAccess / tabs.create，无任何写入类 API。
 */

async function init(): Promise<void> {
  const allowed = await chrome.extension.isAllowedFileSchemeAccess()
  const statusEl = document.getElementById('status')
  const actionsEl = document.getElementById('actions')
  if (!statusEl || !actionsEl) return

  statusEl.dataset.state = allowed ? 'ok' : 'no'
  const textEl = statusEl.querySelector('.text')
  if (textEl) textEl.textContent = allowed ? '文件访问已开启' : '文件访问未开启'

  if (allowed) {
    const hint = document.createElement('p')
    hint.className = 'hint'
    hint.textContent = '在当前页试用：打开任意本地 .md 文件即可预览。'
    actionsEl.replaceChildren(hint)
  } else {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = '打开引导页'
    button.addEventListener('click', () => {
      chrome.tabs.create({ url: chrome.runtime.getURL('guide.html') })
    })
    actionsEl.replaceChildren(button)
  }
}

// 主题三态开关：写 chrome.storage.local（content script 经 storage.onChanged 热跟随）
type ThemeMode = 'auto' | 'light' | 'dark'

async function initTheme(): Promise<void> {
  const seg = document.querySelector('#theme .seg')
  if (!seg) return
  const buttons = [...seg.querySelectorAll<HTMLButtonElement>('button[data-mode]')]
  const applyActive = (mode: ThemeMode): void => {
    for (const b of buttons) b.dataset.active = String(b.dataset.mode === mode)
  }
  const stored: { theme?: unknown } = await chrome.storage.local.get('theme')
  applyActive(stored.theme === 'light' || stored.theme === 'dark' ? stored.theme : 'auto')
  for (const b of buttons) {
    b.addEventListener('click', () => {
      const mode = (b.dataset.mode === 'light' || b.dataset.mode === 'dark' ? b.dataset.mode : 'auto') as ThemeMode
      void chrome.storage.local.set({ theme: mode })
      applyActive(mode)
    })
  }
}

void init()
void initTheme()
