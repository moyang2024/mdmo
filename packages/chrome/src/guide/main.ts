/**
 * guide 页逻辑（权限引导双通道之一，onInstalled 会自动打开本页）。
 * 状态行 = chrome.extension.isAllowedFileSchemeAccess() 实时结果：
 * 进入页面 / 「重新检测」按钮时刷新；点「一键打开」后轮询监听开关翻转
 * （1.5s × 40 次 ≈ 60s，翻绿即停），给出即时反馈。
 * 只读：只调用 isAllowedFileSchemeAccess / tabs.create，无任何写入类 API。
 */

const STATUS_ALLOWED = '已开启「允许访问文件网址」，刷新已打开的 md 标签即可生效。'
const STATUS_FORBIDDEN = '尚未开启「允许访问文件网址」，请按上方四步操作。'

let watcher: ReturnType<typeof setInterval> | null = null
let ticks = 0

function renderStatus(allowed: boolean): void {
  const el = document.getElementById('status')
  if (!el) return
  el.textContent = allowed ? STATUS_ALLOWED : STATUS_FORBIDDEN
  el.dataset.state = allowed ? 'ok' : 'no'
}

async function refreshStatus(): Promise<boolean> {
  const allowed = await chrome.extension.isAllowedFileSchemeAccess()
  renderStatus(allowed)
  return allowed
}

function watchUntilEnabled(): void {
  if (watcher !== null) clearInterval(watcher)
  ticks = 0
  watcher = setInterval(() => {
    ticks += 1
    void refreshStatus().then((allowed) => {
      if (allowed || ticks >= 40) {
        if (watcher !== null) clearInterval(watcher)
        watcher = null
      }
    })
  }, 1500)
}

document.getElementById('open-extensions')?.addEventListener('click', () => {
  chrome.tabs.create({ url: 'chrome://extensions/?id=' + chrome.runtime.id })
  watchUntilEnabled()
})

document.getElementById('recheck')?.addEventListener('click', () => {
  void refreshStatus()
})

void refreshStatus()
