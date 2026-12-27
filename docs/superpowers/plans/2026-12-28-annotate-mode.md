# 批注模式实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 渲染页上方的临时演示画笔——3 色 × 2 粗细、笔画级橡皮、可撤销、零持久化，Chrome 与 VSCode 双宿主一致接入。

**Architecture:** 全部逻辑收拢在 `packages/core/src/annotate.ts`：单例根节点（FAB + 文档坐标 SVG 覆盖层 + 工具条），状态即 DOM（激活/工具 class + 墨迹 path 节点），重渲染时摘下重挂即恢复会话。两宿主各加一行挂载调用。

**Tech Stack:** TypeScript + DOM/SVG（无新依赖）、vitest + jsdom、theme.css 的 `--mdmo-*` 变量。

**Spec:** `docs/superpowers/specs/2026-12-28-annotate-mode-design.md`（计划与 spec 一起读）

## Global Constraints

- 零持久化：不写 chrome.storage / localStorage / 文件；状态只在内存 DOM
- 不触碰 `renderMarkdown` 产物 DOM：批注是 body 末尾的独立覆盖层
- z-index（逐字）：idle 覆盖层 **998**（< TOC 999 < 灯箱 1000，灯箱自然盖墨）；激活 **1001**；FAB 与工具条恒 **1002**
- 工具条/FAB 配色只用现有 `--mdmo-*` 变量；墨迹色是固定常量不随主题
- manifest 零改动、无新权限、无 popup/commands
- 源码直写中文文案与 aria-label（`vite.content.config.ts` 的 `asciiOnly: true` 保证产物 ascii）
- 宿主只挂载不实现：Chrome `takeover()` 尾部与 VSCode `render()` 内各一行；错误页路径不挂载
- 批注会话跨重渲染保持（spec 决策 12）；Esc 与「退出」均可退出
- 墨迹常量：`COLORS = ['#E5484D', '#F0B429', '#3E63DD']`（红/琥珀/蓝），`WIDTHS = [3, 6]`
- 测试：core vitest + jsdom；端到端按 v1 终验收惯例（CfT + CDP controller 执行、VSCode F5 用户手测、夹具 `samples/full.md`）

## Review Focus

1. **重渲染幂等**：整文档替换后出现双实例或丢墨迹/丢会话 → 期望「同一节点、墨迹与激活态原样」。钉住：Task 1 幂等测试 + Task 7 CDP 切主题。
2. **橡皮拖动命中失效**：pointer capture 会把 move 事件重定向到层，若直接读 `e.target` 永远擦不到 → 期望拖动途经即删。钉住：Task 4 stub `elementFromPoint` 测试 + Task 7 CDP 实拖。
3. **旧墨吞事件**：画笔在旧笔画上方起笔若被 path 命中则断笔 → 期望照常起新笔画。钉住：Task 3 断言 pen 态无 eraser class（pointer-events 契约）+ Task 7 CDP 跨旧墨画新笔计数 +1。
4. **idle 墨迹浮在灯箱/TOC 上花屏** → 期望灯箱打开时盖住墨迹。钉住：Task 2 idle class 断言 + Task 7 CDP 灯箱截图。
5. **坐标滚动补偿**：绘制时若漏加 `scrollX/scrollY`，滚动后落点漂移 → 期望文档坐标恒等于 `client + scroll`。钉住：Task 3 scrollX stub 测试 + Task 7 CDP 滚动中段画笔。

---

### Task 1: annotate.ts 骨架与幂等挂载

**Files:**
- Create: `packages/core/src/annotate.ts`
- Test: `packages/core/src/annotate.test.ts`

**Interfaces:**
- Produces: `mountAnnotate(host: ParentNode = document.body): HTMLElement` —— 首调构建 DOM 并挂载；再调摘下重挂到 host、按 `document.documentElement.scrollWidth/scrollHeight` 刷新 SVG 尺寸、**原样返回同一根节点**。返回根：`div.mdmo-annotate`，含 `button.mdmo-annotate-fab`（aria-label「批注」）、`div.mdmo-annotate-layer > svg.mdmo-annotate-svg`、`div.mdmo-annotate-bar`。

- [ ] **Step 1: 写失败测试** `annotate.test.ts`：

```ts
import { afterEach, describe, expect, it } from 'vitest'
import { mountAnnotate } from './annotate'

afterEach(() => { mountAnnotate().remove() })

describe('挂载幂等', () => {
  it('首挂返回 mdmo-annotate 根，全文档唯一', () => {
    const root = mountAnnotate()
    expect(root.className).toBe('mdmo-annotate')
    expect(document.querySelectorAll('.mdmo-annotate')).toHaveLength(1)
    expect(root.querySelector('.mdmo-annotate-fab')).toBeTruthy()
    expect(root.querySelector('.mdmo-annotate-layer svg')).toBeTruthy()
    expect(root.querySelector('.mdmo-annotate-bar')).toBeTruthy()
  })
  it('重复 mount 返回同一节点且不产生第二实例', () => {
    const a = mountAnnotate(); const b = mountAnnotate()
    expect(b).toBe(a)
    expect(document.querySelectorAll('.mdmo-annotate')).toHaveLength(1)
  })
  it('换宿主重挂：节点跟到新宿主且 SVG 尺寸同步文档', () => {
    const root = mountAnnotate()
    const newBody = document.createElement('body')
    document.documentElement.replaceChild(newBody, document.body)
    Object.defineProperty(document.documentElement, 'scrollWidth', { configurable: true, value: 1234 })
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 5678 })
    mountAnnotate()
    expect(root.parentElement).toBe(newBody)
    const svg = newBody.querySelector('.mdmo-annotate-svg')!
    expect(svg.getAttribute('viewBox')).toBe('0 0 1234 5678')
  })
})
```

- [ ] **Step 2: 跑测试确认失败**：`cd packages/core && pnpm exec vitest run src/annotate.test.ts` → FAIL（模块不存在）
- [ ] **Step 3: 实现 `mountAnnotate`**：模块级 `let root/layer/svg/bar/fab` 单例；`buildOnce()` 一次性建 DOM + 装 window resize → syncSize 监听；每次调用 `root.remove()` → `syncSize()`（svg `width/height/viewBox` 三处同步为 `0 0 w h`）→ `host.appendChild(root)`。`document.elementFromPoint` 等一律不做（后续任务）。
- [ ] **Step 4: 跑测试确认通过**：同 Step 2 → PASS（3 用例）
- [ ] **Step 5: 提交**：`git add packages/core/src/annotate.ts packages/core/src/annotate.test.ts && git commit -m "feat(core): 批注层骨架——单例幂等挂载与文档尺寸同步"`（附 `Co-Authored-By: Claude Code <noreply@anthropic.com>`）

### Task 2: 模式切换（进入/退出/Esc）与状态分层 class

**Files:**
- Modify: `packages/core/src/annotate.ts`
- Test: `packages/core/src/annotate.test.ts`（追加 describe）

**Interfaces:**
- Consumes: Task 1 的单例 DOM。
- Produces: 根节点状态 class 契约——激活 `mdmo-annotate--active`（layer 升 1001、接管指针、fab 隐、bar 显），idle 无此 class（layer 998、pointer-events:none）；橡皮工具态 `mdmo-annotate--eraser`（Task 4 消费）。Esc 与「退出」`button.mdmo-annotate-exit` 均回 idle。

- [ ] **Step 1: 追加失败测试**：

```ts
function click(el: Element): void { el.dispatchEvent(new MouseEvent('click', { bubbles: true })) }
function pressEsc(): void { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) }

describe('模式切换', () => {
  it('点 FAB 进入激活态', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    expect(root.classList.contains('mdmo-annotate--active')).toBe(true)
  })
  it('Esc 退出回 idle', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    pressEsc()
    expect(root.classList.contains('mdmo-annotate--active')).toBe(false)
  })
  it('「退出」按钮同效', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    click(root.querySelector('.mdmo-annotate-exit')!)
    expect(root.classList.contains('mdmo-annotate--active')).toBe(false)
  })
})
```

- [ ] **Step 2: 跑测试确认失败**（同前命令，仅跑新 describe）
- [ ] **Step 3: 实现**：`buildOnce()` 内 fab click → 加 `--active`；document 级 keydown（只装一次）`key === 'Escape' && active` → 移除；exit 按钮 click → 移除。工具条内补 exit 按钮。切换纯 class，不做行内样式。
- [ ] **Step 4: 跑测试确认通过**
- [ ] **Step 5: 提交**：`git commit -m "feat(core): 批注模式进出——FAB/Esc/退出按钮与状态分层 class"`

### Task 3: 画笔绘制（pointer → SVG path）

**Files:**
- Modify: `packages/core/src/annotate.ts`
- Test: `packages/core/src/annotate.test.ts`（追加）

**Interfaces:**
- Consumes: Task 2 激活态。工具条内含 3 个 `button.mdmo-annotate-color[data-color]`、2 个 `button.mdmo-annotate-width[data-width]`。
- Produces: 每笔一个 `path.mdmo-annotate-stroke`，属性 `stroke`（COLORS 之一）/ `stroke-width`（WIDTHS 之一）/ `fill="none"` / `stroke-linecap="round"` / `stroke-linejoin="round"`；坐标为文档坐标（client + scroll）。

- [ ] **Step 1: 追加失败测试**：

```ts
function pointer(type: string, x: number, y: number): MouseEvent {
  return new MouseEvent(type, { bubbles: true, clientX: x, clientY: y })
}

describe('画笔绘制', () => {
  it('一次按下-移动-抬起产生一条默认红/3px 圆头路径', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    const layer = root.querySelector('.mdmo-annotate-layer')!
    layer.dispatchEvent(pointer('pointerdown', 10, 10))
    layer.dispatchEvent(pointer('pointermove', 40, 30))
    layer.dispatchEvent(pointer('pointermove', 80, 60))
    layer.dispatchEvent(pointer('pointerup', 80, 60))
    const p = root.querySelectorAll('path.mdmo-annotate-stroke')
    expect(p).toHaveLength(1)
    expect(p[0].getAttribute('stroke')).toBe('#E5484D')
    expect(p[0].getAttribute('stroke-width')).toBe('3')
    expect(p[0].getAttribute('fill')).toBe('none')
    expect(p[0].getAttribute('d')!.startsWith('M 10 10')).toBe(true)
  })
  it('选第二色第二粗细后新笔跟随所选', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    click([...root.querySelectorAll('.mdmo-annotate-color')][1]!)
    click([...root.querySelectorAll('.mdmo-annotate-width')][1]!)
    const layer = root.querySelector('.mdmo-annotate-layer')!
    layer.dispatchEvent(pointer('pointerdown', 0, 0))
    layer.dispatchEvent(pointer('pointerup', 5, 5))
    const p = root.querySelector('path.mdmo-annotate-stroke')!
    expect(p.getAttribute('stroke')).toBe('#F0B429')
    expect(p.getAttribute('stroke-width')).toBe('6')
  })
  it('坐标加滚动补偿（scrollX/Y=100/200 时按文档坐标落笔）', () => {
    Object.defineProperty(window, 'scrollX', { configurable: true, value: 100 })
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 200 })
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    const layer = root.querySelector('.mdmo-annotate-layer')!
    layer.dispatchEvent(pointer('pointerdown', 10, 10))
    layer.dispatchEvent(pointer('pointerup', 10, 10))
    expect(root.querySelector('path.mdmo-annotate-stroke')!.getAttribute('d')).toContain('110 210')
  })
  it('pen 态不含 eraser 态 class（pointer-events 契约，见 Review Focus 3）', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    expect(root.classList.contains('mdmo-annotate--eraser')).toBe(false)
  })
})
```

- [ ] **Step 2: 跑测试确认失败**
- [ ] **Step 3: 实现**：layer 上 `pointerdown/pointermove/pointerup/pointercancel`；pen 起笔建 path（`d = "M x y"`），move 用中点二次平滑追加——固定算法：记 prev 点，每次 `d += \` Q ${prev.x} ${prev.y} ${(prev.x + cur.x) / 2} ${(prev.y + cur.y) / 2}\``，抬笔补最后一段到终点；`setPointerCapture` 用 try/catch 包（jsdom 无此 API，静默跳过）。坐标 `x = e.clientX + window.scrollX`。color/width 按钮点击改选中态（class + 后续 stroke 取值），四个点钮均带中文 aria-label + title（如「红色」「琥珀色」「蓝色」「细」「粗」）。
- [ ] **Step 4: 跑测试确认通过**（scrollX/Y stub 在本 describe 结束后恢复原值）
- [ ] **Step 5: 提交**：`git commit -m "feat(core): 画笔绘制——文档坐标、圆头平滑笔迹、颜色粗细选择"`

### Task 4: 橡皮擦除、撤销栈与清空

**Files:**
- Modify: `packages/core/src/annotate.ts`
- Test: `packages/core/src/annotate.test.ts`（追加）

**Interfaces:**
- Consumes: Task 3 的 stroke path 与工具条结构。
- Produces: 撤销动作类型 `type AnnotateAction = { kind: 'add'; path: SVGPathElement } | { kind: 'erase'; path: SVGPathElement } | { kind: 'clear'; paths: SVGPathElement[] }`；`button.mdmo-annotate-tool`（橡皮，激活带 data-active）、`button.mdmo-annotate-undo`（栈空带 disabled）、`button.mdmo-annotate-clear`。橡皮命中契约：`document.elementFromPoint(clientX, clientY)?.closest('.mdmo-annotate-stroke')`。

- [ ] **Step 1: 追加失败测试**：

```ts
// 公共 helper：进激活态并画 n 笔（(10,10)→(50,50) 平行线，y 偏移 i*30）；
// 若单例残留橡皮态（上一用例切过），先 click 橡皮按钮切回 pen
function drawStrokes(root: HTMLElement, n: number): void { /* … */ }

// jsdom 的 elementFromPoint 可能未实现，spyOn 会抛：直接赋值 stub，finally 恢复
function stubHit(el: Element | null): () => void {
  const orig = document.elementFromPoint
  document.elementFromPoint = () => el
  return () => { document.elementFromPoint = orig }
}

describe('橡皮与撤销', () => {
  it('橡皮态下按下命中处删除整条', () => {
    const root = mountAnnotate()
    drawStrokes(root, 2)
    click(root.querySelector('.mdmo-annotate-tool')!)
    const restore = stubHit(root.querySelectorAll('path.mdmo-annotate-stroke')[0]!)
    try {
      root.querySelector('.mdmo-annotate-layer')!.dispatchEvent(pointer('pointerdown', 20, 20))
    } finally { restore() }
    expect(root.querySelectorAll('path.mdmo-annotate-stroke')).toHaveLength(1)
  })
  it('撤销恢复被擦的笔', () => {
    // 同上先擦一条，再 click undo → 2 条恢复
  })
  it('清空全删，一次撤销全恢复', () => {
    // drawStrokes(3) → click clear → 0 条 → click undo → 3 条
  })
  it('撤销按钮 disabled 跟随栈空', () => {
    // 初始 disabled；画一笔后可用；撤销后回到 disabled
  })
  it('空栈撤销无操作不抛', () => {
    click(root.querySelector('.mdmo-annotate-undo')!)  // expect 无变化、不抛
  })
})
```
- [ ] **Step 2: 跑测试确认失败**
- [ ] **Step 3: 实现**：`undoStack: AnnotateAction[]`；橡皮 pointerdown/move 走 `eraseAt(e)`（elementFromPoint + closest，命中即 `path.remove()` 并压 `{kind:'erase'}`）；undo 弹栈逆操作（add→移除、erase→`svg.appendChild(path)`、clear→逐条 append 回）；clear 压 `{kind:'clear'}`；每次栈变动 `syncUndoDisabled()`。
- [ ] **Step 4: 跑测试确认通过**
- [ ] **Step 5: 提交**：`git commit -m "feat(core): 笔画级橡皮与动作制撤销栈（含清空可撤销）"`

### Task 5: theme.css 批注样式（状态分层 + 工具条视觉）

**Files:**
- Modify: `packages/core/src/theme.css`（文件末尾追加一段，注释头「批注模式」）

**Interfaces:**
- Consumes: Task 1–4 的全部 class 契约。
- Produces: 视觉与层级落地，无新接口。

- [ ] **Step 1: 追加样式**（值即决策，逐条落地）：
  - `.mdmo-annotate-layer`：`position: absolute; inset: 0 auto auto 0; z-index: 998; pointer-events: none; touch-action: none`；激活态 `.mdmo-annotate--active .mdmo-annotate-layer`：`z-index: 1001; pointer-events: auto`。svg `display: block; overflow: visible`。
  - `.mdmo-annotate-stroke { pointer-events: none }`；仅 `.mdmo-annotate--active.mdmo-annotate--eraser` 下 `pointer-events: stroke`（Review Focus 3 契约的 CSS 面）。
  - `.mdmo-annotate-fab`：`position: fixed; z-index: 1002; right: 16px; bottom: 64px`（目录按钮上方，避让 `.mdmo-toc` 右下角；若与 TOC toggle 视觉重叠，微调 bottom 值）；圆形 40px，`background: var(--mdmo-bg-alt); color: var(--mdmo-fg); border: 1px solid var(--mdmo-border); border-radius: 50%`，hover 用 `--mdmo-accent`。
  - `.mdmo-annotate--active .mdmo-annotate-fab { display: none }`；`.mdmo-annotate-bar`：`position: fixed; z-index: 1002; left: 50%; transform: translateX(-50%); bottom: 16px; display: none; gap: 4px; padding: 6px 10px; border-radius: var(--mdmo-radius); background: var(--mdmo-bg-alt); border: 1px solid var(--mdmo-border); box-shadow: 0 4px 16px rgba(0,0,0,.15)`；激活态 `display: flex`。
  - 色点：`.mdmo-annotate-color span` 20px 圆点，背景用 COLORS 常量内联到三个 `data-color` 选择器（0→#E5484D、1→#F0B429、2→#3E63DD）；选中态外圈 `outline: 2px solid var(--mdmo-accent)`。粗细点同理两档圆点（6px/10px）。文字按钮（橡皮/撤销/清空/退出）样式对齐现有 `.mdmo-toc` 按钮观感；`[disabled]` 半透明。
- [ ] **Step 2: 验证**：`cd packages/core && pnpm test`（样式不破坏既有快照）+ `cd packages/chrome && pnpm build`（asciiOnly 构建含新 CSS 无报错）
- [ ] **Step 3: 提交**：`git commit -m "feat(core): 批注层样式——状态分层 z-index 与明暗工具条"`

### Task 6: 双宿主接线 + 导出 + README

**Files:**
- Modify: `packages/core/src/index.ts`（导出行）
- Modify: `packages/chrome/src/content.ts:126`（`appendChild(createTocPanel(...))` 之后加 `mountAnnotate()`）
- Modify: `packages/vscode/webview/src/main.ts:117`（`.mdmo-toc` 重建之后加 `mountAnnotate()`）
- Modify: `README.md`（特性清单加一行：`- **批注模式**：演示画笔，圈画重点即用即弃，不存储、关闭即清`）

**Interfaces:**
- Consumes: `mountAnnotate`（Task 1 签名）。
- Produces: 双宿主可用；无新接口。

- [ ] **Step 1: 加导出**：index.ts 末行改为 `export { applyTheme, createTocPanel, enhanceCodeBlocks, enhanceDiagrams, mountAnnotate, openDiagramLightbox } from './shell'`（注：`mountAnnotate` 实际从 `'./annotate'` 导出，与 shell 拆开一行，保持来源清晰）
- [ ] **Step 2: 接线两宿主**（各一行，按 spec 约束 6 的挂载点）；**Step 3: 构建**：`cd packages/chrome && pnpm build && pnpm check`、`cd packages/vscode && pnpm build` → 全绿零 TS 错误；**Step 4: core 全量测试**：`cd packages/core && pnpm test` → 全 PASS；**Step 5: 提交**：`git commit -m "feat: 批注模式双宿主接入（chrome content + vscode webview）"`

### Task 7: 端到端验证（CfT + CDP，VSCode 手测清单）

**Files:**
- Create: 临时 CDP 驱动脚本（放系统临时目录，不入库；沿用 v1 终验收惯例：Chrome for Testing + `--remote-debugging-port`，`--load-extension=packages/chrome/dist`，CDP `Runtime.evaluate` + `Input.dispatchMouseEvent`）

**Interfaces:**
- Consumes: Task 6 构建产物 `packages/chrome/dist`；夹具 `samples/full.md`（含 mermaid ×2，灯箱可测）。

- [ ] **Step 1: `cd packages/chrome && pnpm build`**；加载扩展打开 `samples/full.md` 的 file:// URL，断言 `.mdmo-annotate-fab` 存在且全文档唯一
- [ ] **Step 2: 按 spec 验收 2 逐项过**（每项记录 ✅/❌ + 证据）：
  CDP `Input.dispatchMouseEvent` 画两笔 → path 计数 2；`Input.dispatchMouseEvent` mouseWheel 下滚 → 已画 path 的 getBoundingClientRect 随内容上移（墨迹跟随）；popup/storage 触发切主题 → `.mdmo-annotate--active` 仍在、path 计数不变、工具条仍可见（会话保持）；激活态对链接坐标 dispatch click → 页面未导航；Esc → 交互恢复（链接可点）；点图表「⛶」开灯箱 → 截图确认墨迹被盖住不花屏（Review Focus 4）；`Page.reload` → path 计数 0 且 fab 存在（关页即清）
- [ ] **Step 3: 按 spec 验收 3 过 VSCode**（用户 F5 手测，给清单）：画笔/橡皮/撤销可用；切编辑器主题工具条跟随；编辑源文件 ~300ms 重渲染后会话保持且墨迹仍在
- [ ] **Step 4: 失败项修复后重跑对应步骤**（回最小任务修，不在此任务内打补丁）；**Step 5: 全绿后提交验证记录**到本计划文件末尾「验证记录」小节：`git commit -m "docs(plan): 批注模式端到端验证记录"`
- [ ] **Step 6: 反目标复查**：`grep -rn "storage\|localStorage" packages/core/src/annotate.ts` 无命中；`git diff main -- packages/chrome/public/manifest.json` 为空

## 验证记录

日期：2026-12-28 · Chrome for Testing 159.0.8154.112（@puppeteer/browsers 下载）+ CDP 自动化 · 夹具 samples/full.md

| 项 | 结果 | 证据 |
|---|---|---|
| T1 入口唯一 | ✅ | `.mdmo-annotate-fab` 全文档 1 个 |
| T2 进入激活态 | ✅ | active class + 工具条 flex + FAB 隐藏 + layer pointer-events:auto |
| T3 画笔两笔 | ✅ | 2 path，首笔 #E5484D（t3-strokes.png） |
| T4 滚动墨迹跟随 | ✅ | 滚轮 600px，墨迹位移 600.0px（Δ<3px 判据） |
| T5 切主题会话保持+墨迹保留 | ✅ | 暗色 rgb(20,20,19) 下 active 保持、2 笔保留、工具条 flex（t5-dark-session.png） |
| T6 激活态拦截链接点击 | ✅ | 真实命中点击内部链接，URL 未变 |
| T7 Esc 退出+交互恢复+墨迹保留 | ✅ | 退出后 TOC 可点开收，2 笔仍在 |
| T8 灯箱盖住墨迹+入口隐藏 | ✅ | 灯箱 1000 / 墨迹 998 / fabHidden:true（t8-lightbox-over-ink.png） |
| T9 刷新即清 | ✅ | reload 后 0 笔、入口在、未激活 |
| T10 反目标复核 | ✅ | annotate.ts 无 storage/localStorage/indexedDB 命中；manifest 相对基点 diff 为空 |
| T11 文档底部画笔落墨+接管（终审 I-1 修复证明） | ✅ | 滚到页尾激活态画笔落墨（paths+1）、elementFromPoint 命中 layer、layerH 收敛=docH=5884 |

验证中修复：灯箱打开时 FAB 恒 1002 浮在灯箱上（截图目检发现）→ `body:has(.mdmo-lightbox)` 纯 CSS 隐藏，spec 约束 5 已同步补订。

**终审后修复轮（2026-12-28，commit 8e88ac3）**：终审 I-1（覆盖层尺寸在水合增高后失同步，旧高度以下画笔死区）——`syncSize` 增 ResizeObserver 通道，且 `mountAnnotate` 每次重挂重新观察当前 body（Chrome 整文档替换换 body，旧观察目标失效；探针实测定位）；终审 M-1 升格修复（spec 明文要求按钮 title）——9 个按钮补齐。单元 103/103、三包构建+tsc 绿、CDP 11/11（T11 为 I-1 修复证明，RED→GREEN）。

注：Chrome 137+ 忽略 `--load-extension`（品牌版与 CfT 皆然），改用 `--enable-unsafe-extension-debugging` + CDP `Extensions.loadUnpacked`——后续验收沿用此通道。

**VSCode（F5）手测清单（用户执行，spec 验收 3）**：
1. 预览 .md → 右下角 ✎ 圆钮出现，点它进批注，工具条浮现
2. 画笔圈画 → 圈痕随滚动移动；换颜色/粗细生效
3. 橡皮擦除整条 → 撤销恢复；清空 → 撤销恢复
4. 编辑源文件（~300ms 重渲染）→ 工具条仍在、墨迹仍在（会话保持）
5. 切编辑器明暗主题 → 工具条跟随；Esc / 退出 → 恢复交互
6. 关闭预览重开 → 墨迹消失（零残留）
