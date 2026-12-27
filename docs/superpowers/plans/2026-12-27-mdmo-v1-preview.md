# mdmo v1 预览版实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建共享渲染内核 core，并以其为基础交付 Chrome（MV3）与 VSCode 两个 Markdown 本地文件预览插件，渲染结果两端一致。

**Architecture:** pnpm monorepo 三包：`packages/core`（markdown-it 管线 + Claude 风格主题 CSS + 编码探测 + 资产/链接钩子）、`packages/chrome`（content script 接管 `file://` 的 md，service worker 取原始字节）、`packages/vscode`（每文件一个 WebView 面板，两阶段资产解析协议）。

**Tech Stack:** TypeScript 5、pnpm workspaces、Vite、vitest（jsdom）、markdown-it 14、DOMPurify 3、highlight.js 11、KaTeX 0.16、markdown-it-texmath、markdown-it-anchor、markdown-it-task-lists、mermaid 11、esbuild（vscode host）。

**Spec:** `docs/superpowers/specs/2026-12-27-mdmo-design.md`（实现时需同时阅读）

## Global Constraints

- 管线配置固定：markdown-it `{ html: true, linkify: true, typographer: false }`；typographer 永不开启。
- 消毒在 core 内、渲染输出统一过 DOMPurify；`<script>`/`<iframe>`/`<style>`/`<form>`/`<object>`/`<embed>` 一律剔除。
- 禁止任何运行时联网资源（CDN script、在线字体、远程图片默认行为除外——文档里的外链图片仍按浏览器/宿主默认加载）。
- 编码探测顺序固定：UTF-16 BOM → UTF-8 BOM（剥除）→ UTF-8 严格解码（`fatal: true`）→ 失败回退 GB18030。
- 主题色基准：浅底 `#FAF9F5`、次级底 `#F0EEE6`、文字 `#141413`、强调 `#D97757`；`data-theme="light|dark"` + `prefers-color-scheme` 双通道。
- 相对链接统一输出 `<a href="<解析后URL>" data-mdmo-href="<原始ref>">`；外链（http/https）加 `target="_blank" rel="noopener"`。
- VSCode：每文件一个面板（Map 按 URI 管理）、去抖 300ms、`retainContextWhenHidden: true`。
- 预览管线**绝不写入**用户文件（chrome/vscode 代码中不出现 fs 写调用、downloads 修改）。
- Node ≥ 20（TextDecoder 完整 ICU），pnpm ≥ 9（根 package.json `"packageManager": "pnpm@9"`）。
- 所有包构建产物本地化：Chrome content 构建关闭外部资源引用（字体等转 data URI），VSCode 资源走 `asWebviewUri`。
- 提交信息格式：`<type>(<scope>): <中文描述>`。

## Review Focus

规格隐含、但任务测试不直接覆盖、最可能咬到使用者的五类输入：

1. **GBK 字节流中混杂非法/截断序列** → 使用者期望不抛错、降级为 GB18030 解码显示近似内容。测试：Task 7「混合坏字节不抛错」。
2. **空文件或纯空白文件** → 使用者期望得到干净空页面而非报错或残缺接管。测试：Task 9「renderMarkdown 空输入」。
3. **恶意内嵌 HTML**（`<script>`、`onerror`、`javascript:` 链接、`<iframe>`）→ 使用者期望渲染时被剔除、无脚本执行。测试：Task 3 消毒断言。
4. **畸形结构**（未闭合围栏、错位表格、超深嵌套引用）→ 使用者期望解析不抛错、输出合理降级。测试：Task 1「畸形输入不抛错」。
5. **百 KB 级大文档** → 使用者期望 1 秒内完成全文重渲染。验证：Task 9 性能步骤（500KB 文档渲染 < 1000ms）。
6. **预览写文件**（反目标）→ 期望永不发生。钉死方式：Task 10/13 的代码步骤明确「无写入调用」，Task 14 终验清单含复查项。

---

### Task 1: Monorepo 脚手架 + core 管线（GFM）

**Files:**
- Create: `package.json`（根）、`pnpm-workspace.yaml`、`tsconfig.base.json`、`.gitignore`
- Create: `packages/core/package.json`、`packages/core/tsconfig.json`、`packages/core/vitest.config.ts`
- Create: `packages/core/src/markdown.ts`、`packages/core/src/markdown.test.ts`

**Interfaces:**
- Produces（后续所有 core 任务依赖）:
```ts
// packages/core/src/markdown.ts
export interface RenderEnv {
  baseUrl?: string;                                             // 相对路径解析基准
  resolveAssetPath?: (ref: string, baseUrl: string) => string;  // 图片 src 钩子，可返回占位符
  resolveLink?: (ref: string, baseUrl: string) => string;       // 链接 href 钩子
}
export function createMd(): MarkdownIt  // 完整管线实例；测试经 md.render(src, env) 调用
```

- [ ] **Step 1: 写脚手架文件**

`pnpm-workspace.yaml`：`packages: ['packages/*']`。根 `package.json`：`{"private":true,"packageManager":"pnpm@9.0.0","scripts":{"test":"pnpm -r --parallel test","build":"pnpm -r build"}}`。`tsconfig.base.json`：`strict:true, target:ES2022, module:ESNext, moduleResolution:Bundler, lib:["ES2022","DOM","DOM.Iterable"]`。`.gitignore`：`node_modules/`、`dist/`、`out/`、`packages/vscode/media/`。core 的 `vitest.config.ts`：`test:{ environment:'jsdom', include:['src/**/*.test.ts'] }`。

- [ ] **Step 2: 安装依赖**

Run: `pnpm add -w -D typescript vitest jsdom @types/node && pnpm --filter @mdmo/core add markdown-it && pnpm --filter @mdmo/core add -D @types/markdown-it`

- [ ] **Step 3: 写失败测试** `src/markdown.test.ts`

```ts
import { describe, it, expect } from 'vitest'
import { createMd } from './markdown'

describe('GFM 管线', () => {
  const md = createMd()
  it('表格渲染', () => expect(md.render('|a|b|\n|-|-|\n|1|2|\n').rendered).toContain('<table>'))
  it('任务列表复选框', () => expect(md.render('- [x] done').rendered).toContain('<input'))
  it('删除线', () => expect(md.render('~~s~~').rendered).toContain('<del>'))
  it('自动链接', () => expect(md.render('https://a.com').rendered).toContain('<a href="https://a.com"'))
  it('typographer 关闭：直引号不改写', () => expect(md.render('say "hi"').rendered).toContain('&quot;hi&quot;'))
  it('畸形输入不抛错', () => { expect(() => md.render('```unclosed\n\n|broken|table\n> > > deep').rendered).not.toThrow() })
})
```
（`.rendered` 辅助：测试内直接断言返回串即可，不建 helper——把上面 `.rendered` 全部替换为直接比较返回值。）

- [ ] **Step 4: 跑测试确认失败** — Run: `pnpm --filter @mdmo/core test` → Expected: FAIL（createMd 未定义）

- [ ] **Step 5: 实现 `createMd()`**

markdown-it 实例配置 Global Constraints 所定三项；插件：`markdown-it-task-lists`。导出 `RenderEnv` 与 `createMd`。此任务先不加 sanitizer/高亮等（后续任务装）。

- [ ] **Step 6: 跑测试确认通过** — Run: `pnpm --filter @mdmo/core test` → Expected: PASS

- [ ] **Step 7: Commit** — `git add -A && git commit -m "feat(core): monorepo 脚手架与 GFM 渲染管线"`

---

### Task 2: Chrome spike——实测 .md 打开行为（手动，决定接管路线）

**Files:**
- Create: `packages/chrome/spike/manifest.json`、`packages/chrome/spike/content.js`、`samples/spike.md`
- Create: `packages/chrome/SPIKE.md`（结论记录）

**Interfaces:**
- Produces: `SPIKE.md` 中的结论行 `ROUTE=INLINE` 或 `ROUTE=DOWNLOAD`。INLINE → Task 10/11 按计划执行；DOWNLOAD → **停下，回报重修计划**（主路线不成立）。

- [ ] **Step 1: 写最小可加载件**（手写，无构建工具）

`spike/manifest.json`：
```json
{ "manifest_version": 3, "name": "mdmo-spike", "version": "0.0.1",
  "content_scripts": [{ "matches": ["file:///*/*.md", "file:///*/*.markdown"], "js": ["content.js"] }] }
```
`spike/content.js`：`document.body.style.background='#0f0'; document.title='mdmo-spike-hit'`。
`samples/spike.md`：一行 `# spike`。

- [ ] **Step 2: 手动实测**（或经本环境浏览器自动化工具执行）

chrome://extensions 开发者模式 → 加载 `packages/chrome/spike`（先详情页开启「允许访问文件网址」）→ 打开 `samples/spike.md` 的 file:// 绝对路径。

- [ ] **Step 3: 记录结论**

观察到页面变绿且标题变更 → `ROUTE=INLINE`；触发下载 → `ROUTE=DOWNLOAD`。写入 `SPIKE.md`（结论 + Chrome 版本号 + 日期）。

- [ ] **Step 4: Commit** — `git add -A && git commit -m "chore(chrome): spike 实测 .md 打开行为，记录接管路线"`

---

### Task 3: core 消毒层（DOMPurify）

**Files:**
- Modify: `packages/core/src/markdown.ts`（render 输出接消毒）
- Create: `packages/core/src/sanitize.ts`、`packages/core/src/sanitize.test.ts`
- Modify: `packages/core/src/markdown.test.ts`（追加用例）

**Interfaces:**
- Consumes: Task 1 `createMd()`
- Produces: `sanitize.ts` 导出 `export function sanitizeHtml(html: string): string`；`createMd()` 的输出自此**全部**过消毒（后续任务的 katex/mermaid 用例都隐含经过它）。

- [ ] **Step 1: 安装** — `pnpm --filter @mdmo/core add dompurify && pnpm --filter @mdmo/core add -D @types/dompurify`（DOMPurify 3.x 自带类型则省 types）

- [ ] **Step 2: 写失败测试**（追加到 sanitize.test.ts）

```ts
import { sanitizeHtml } from './sanitize'
it.each([
  ['<script>alert(1)</script>hi', v => !v.includes('script') && v.includes('hi')],
  ['<img src=x onerror=alert(1)>', v => !v.includes('onerror')],
  ['<iframe src="//e.com"></iframe>', v => !v.includes('iframe')],
  ['<a href="javascript:alert(1)">x</a>', v => !v.includes('javascript:')],
  ['<details><summary>t</summary>b</details>', v => v.includes('<details>')],
  ['<kbd>Ctrl</kbd>', v => v.includes('<kbd>')],
])('消毒 %j', (input, check) => expect(check(sanitizeHtml(input))).toBe(true))
```
并在 `markdown.test.ts` 追加：`md.render('<script>1</script>**b**')` 输出无 `script` 且有 `<strong>`（证明管线已接消毒）。

- [ ] **Step 3: 跑测试确认失败** — `pnpm --filter @mdmo/core test` → FAIL

- [ ] **Step 4: 实现** — `sanitizeHtml` 用 DOMPurify 默认配置 + `FORBID_TAGS: ['script','iframe','style','form','object','embed']`（事件属性与 javascript: 协议默认已剔除）。在 `createMd()` 内包裹 `md.render`。

- [ ] **Step 5: 跑测试确认通过** → PASS

- [ ] **Step 6: Commit** — `git commit -am "feat(core): DOMPurify 消毒层接入渲染管线"`

---

### Task 4: core 代码高亮（highlight.js）

**Files:**
- Create: `packages/core/src/highlight.ts`、`packages/core/src/highlight.test.ts`
- Modify: `packages/core/src/markdown.ts`（fence 高亮）、`packages/core/package.json`（依赖）

**Interfaces:**
- Produces: fence 输出固定为 `<pre class="mdmo-code"><code class="hljs language-<lang>">…</code></pre>`；无语言/未知语言降级为转义文本。hljs 从 `highlight.js/lib/common` 注册（控制体积）。
- 选型理由（spec 要求落档）：highlight.js 为同步渲染、体积小于 Shiki、无异步初始化，利于未来内嵌所见即所得编辑器时复用同一管线。

- [ ] **Step 1: 安装** — `pnpm --filter @mdmo/core add highlight.js`

- [ ] **Step 2: 写失败测试**

```ts
it('js 代码块高亮', () => { const h = md.render('```js\nconst a = 1\n```'); expect(h).toContain('hljs-keyword'); expect(h).toContain('language-js') })
it('未知语言降级转义', () => { const h = md.render('```nope\n<b>\n```'); expect(h).toContain('&lt;b&gt;'); expect(h).not.toContain('hljs-keyword') })
```

- [ ] **Step 3: 确认失败 → Step 4: 实现**（`md.set({ highlight })` + fence 包一层 `mdmo-code`）**→ Step 5: 确认通过**

- [ ] **Step 6: Commit** — `git commit -am "feat(core): highlight.js 代码高亮（common 子集 + mdmo-code 包裹）"`

---

### Task 5: core 数学公式（KaTeX）

**Files:**
- Create: `packages/core/src/math.test.ts`
- Modify: `packages/core/src/markdown.ts`、`packages/core/package.json`

**Interfaces:**
- Produces: 行内 `$…$` → `span.katex`（内含 KaTeX HTML），块级 `$$…$$` → `span.katex-display`。texmath 配置固定 `{ engine: katex, delimiters: 'dollars', katexOptions: { throwOnError: false } }`。KaTeX CSS（含字体）由 Task 9 的样式入口统一 `import 'katex/dist/katex.min.css'`。

- [ ] **Step 1: 安装** — `pnpm --filter @mdmo/core add katex markdown-it-texmath`

- [ ] **Step 2: 写失败测试**

```ts
it('行内公式', () => expect(md.render('$E=mc^2$')).toContain('katex'))
it('块级公式', () => expect(md.render('$$\n\\int_0^1 x dx\n$$')).toContain('katex-display'))
it('公式输出经消毒后存活', () => expect(md.render('$a_1$')).toContain('class="katex"'))  // 隐含证明消毒不误伤
it('非法公式不抛错', () => expect(() => md.render('$\\bad{$')).not.toThrow())
```

- [ ] **Step 3: 确认失败 → Step 4: 实现**（texmath 按上述配置 `md.use`）**→ Step 5: 确认通过**

- [ ] **Step 6: Commit** — `git commit -am "feat(core): KaTeX 数学公式（texmath dollars 定界）"`

---

### Task 6: core mermaid 集成（占位 + 水合 API）

**Files:**
- Create: `packages/core/src/mermaid.ts`、`packages/core/src/mermaid.test.ts`
- Modify: `packages/core/src/markdown.ts`（fence mermaid 分流）

**Interfaces:**
- Produces:
```ts
// mermaid 语言围栏输出占位：<pre class="mermaid"><转义后的图表源码></pre>（不走 hljs）
export async function hydrateMermaid(root: ParentNode, theme: 'light' | 'dark'): Promise<void>
// 实现：动态 import('mermaid')，initialize({ startOnLoad:false, securityLevel:'strict', theme:'base',
//   themeVariables:{ background:'<按主题>', primaryColor:'#D97757', primaryTextColor:'<按主题>', lineColor:'<按主题>' } })
// 然后 mermaid.run({ querySelector:'.mermaid', rootNode: root })
```

- [ ] **Step 1: 安装** — `pnpm --filter @mdmo/core add mermaid`

- [ ] **Step 2: 写失败测试**（只测占位；水合在 Task 10/13 手动验证）

```ts
it('mermaid 围栏输出占位', () => {
  const h = md.render('```mermaid\ngraph TD\nA-->B\n```')
  expect(h).toContain('<pre class="mermaid">'); expect(h).toContain('A--&gt;B'); expect(h).not.toContain('hljs')
})
```

- [ ] **Step 3: 确认失败 → Step 4: 实现**（fence 判断 `info === 'mermaid'`；`hydrateMermaid` 按上述签名）**→ Step 5: 确认通过**

- [ ] **Step 6: Commit** — `git commit -am "feat(core): mermaid 占位渲染与异步水合 API"`

---

### Task 7: core 编码探测解码（UTF-8 / GB18030）

**Files:**
- Create: `packages/core/src/decode.ts`、`packages/core/src/decode.test.ts`

**Interfaces:**
- Produces: `export function decodeText(bytes: Uint8Array): string`——顺序按 Global Constraints；UTF-8 BOM 剥除；坏字节永不抛错。

- [ ] **Step 1: 写失败测试**

```ts
it('UTF-8', () => expect(decodeText(new TextEncoder().encode('中文 content'))).toBe('中文 content'))
it('UTF-8 BOM 剥除', () => expect(decodeText(new Uint8Array([0xEF,0xBB,0xBF, ...new TextEncoder().encode('x')]))).toBe('x'))
it('GBK 回退', () => expect(decodeText(new Uint8Array([0xD6,0xD0,0xCE,0xC4]))).toBe('中文'))  // “中文”的 GBK 字节
it('UTF-16LE BOM', () => expect(decodeText(new Uint8Array([0xFF,0xFE,0x26,0x00]))).toBe('&'))
it('坏字节不抛错', () => expect(() => decodeText(new Uint8Array([0xFF,0xD6,0xD0,0x80]))).not.toThrow())
```

- [ ] **Step 2: 确认失败 → Step 3: 实现 → Step 4: 确认通过**

- [ ] **Step 5: Commit** — `git commit -am "feat(core): 编码探测解码（BOM/UTF-8 strict/GB18030 回退）"`

---

### Task 8: core 资产与链接钩子

**Files:**
- Create: `packages/core/src/links.test.ts`
- Modify: `packages/core/src/markdown.ts`（image/link 渲染规则）

**Interfaces:**
- Produces（规则行为，宿主据此消费）:
  - 图片：`src = env.resolveAssetPath?.(ref, baseUrl) ?? new URL(ref, baseUrl).href`；无 baseUrl 时 src 保持原 ref。
  - 内部 md 链接（ref 以 `.md`/`.markdown` 结尾且非 http/https）：`href = env.resolveLink?.(ref, baseUrl) ?? 绝对 URL`，另加 `data-mdmo-href="<原始ref>"`。
  - 外链：`target="_blank" rel="noopener"`，不加 data 属性。

- [ ] **Step 1: 写失败测试**

```ts
const base = { baseUrl: 'file:///d/note/' }
it('md 相对链接改写+data 属性', () => {
  const h = md.render('[x](./b.md)', base)
  expect(h).toContain('href="file:///d/note/b.md"'); expect(h).toContain('data-mdmo-href="./b.md"')
})
it('外链 target blank', () => expect(md.render('[g](https://a.com)', base)).toContain('target="_blank"'))
it('图片走 resolveAssetPath 占位符', () => {
  const h = md.render('![a](./i.png)', { ...base, resolveAssetPath: (r) => `__mdmo_asset_${r}__` })
  expect(h).toContain('src="__mdmo_asset_./i.png__"')
})
it('无 baseUrl 保持原 ref', () => expect(md.render('![a](./i.png)')).toContain('src="./i.png"'))
```

- [ ] **Step 2: 确认失败 → Step 3: 实现**（覆盖 image/renderer 与 link_open 双规则，读 `env`）**→ Step 4: 确认通过**

- [ ] **Step 5: Commit** — `git commit -am "feat(core): 资产/链接解析钩子与 data-mdmo-href"`

---

### Task 9: core 汇总 API + TOC + Claude 主题 + 样例与快照

**Files:**
- Create: `packages/core/src/index.ts`、`packages/core/src/toc.ts`、`packages/core/src/toc.test.ts`、`packages/core/src/render.test.ts`
- Create: `packages/core/src/theme.css`、`packages/core/src/code.css`
- Create: `packages/core/src/shell.ts`（主题应用 + TOC 面板 DOM，无框架）
- Create: `samples/full.md`、`samples/make-fixtures.mjs`、`samples/sample-image.png`（生成）、`samples/gbk-sample.md`（生成）
- Modify: `packages/core/src/markdown.ts`（装 markdown-it-anchor）、根 `package.json`（devDep iconv-lite）

**Interfaces:**
- Consumes: 前 8 个任务的全部导出。
- Produces（两个宿主依赖的最终公共 API）:
```ts
// packages/core/src/index.ts
import './theme.css'; import './code.css'; import 'katex/dist/katex.min.css'
export interface TocItem { level: number; text: string; id: string; children: TocItem[] }
export interface RenderResult { html: string; toc: TocItem[] }
export function renderMarkdown(src: string, env?: RenderEnv): RenderResult
export { hydrateMermaid } from './mermaid'
export { decodeText } from './decode'
export { applyTheme, createTocPanel } from './shell'
// shell.ts: applyTheme(doc, 'light'|'dark'|'auto') → 设 data-theme（auto 用 matchMedia 监听）
//          createTocPanel(toc): HTMLElement → <nav class="mdmo-toc"> 折叠面板（按钮 + 列表锚点跳转）
// markdown-it-anchor 配置：slugify 带同名去重计数（-1 后缀），tabIndex:false
```

- [ ] **Step 1: 写样例生成脚本** `samples/make-fixtures.mjs`：用 iconv-lite 把固定中文内容编码写 `gbk-sample.md`；用内置 1x1 PNG base64 写 `sample-image.png`。Run: `node samples/make-fixtures.mjs`，产物一并提交。
- [ ] **Step 2: 手写 `samples/full.md`**：必须含——10+ 语言代码块、行内+块级公式、mermaid 流程图+时序图、GFM 表格、任务列表、`![图](./sample-image.png)` 相对图片、`[跳转](./gbk-sample.md)` 相对 md 链接、内嵌安全 HTML（details/kbd）、≥4 级嵌套标题（含两个同名标题）。
- [ ] **Step 3: 写失败测试**（toc.test.ts：层级嵌套正确、同名标题 slug 去重 `-1`；render.test.ts：空输入返回 `{html:'',toc:[]}` 不抛错；`renderMarkdown(samples 内容)` 断言含 `<table>`/`katex`/`class="mermaid"`/`hljs`/`data-mdmo-href` + `toMatchSnapshot()`；性能：循环生成 ~500KB 文档，`renderMarkdown` 耗时 < 1000ms；**位置映射保留**：`createMd().parse('# h\n')` 的 heading_open token `map` 为 `[[0,1]]`，证明管线未丢弃行号信息）
- [ ] **Step 4: 确认失败 → Step 5: 实现**（toc 提取、anchor 装配、index 汇总、theme.css 按 Global Constraints 色值写 CSS 变量双通道、shell 按签名）**→ Step 6: 确认通过**
- [ ] **Step 7: 构建 sanity** — core 加 lib 构建脚本（vite lib 模式，入口 `src/index.ts`），`pnpm --filter @mdmo/core build` 成功、产物含 css 与字体资产。
- [ ] **Step 8: Commit** — `git add -A && git commit -m "feat(core): renderMarkdown 公共 API、TOC、Claude 主题与样例快照"`

---

### Task 10: Chrome 接管主路线（service worker + content script）

**Files:**
- Create: `packages/chrome/{package.json,vite.config.ts,vite.content.config.ts,tsconfig.json}`
- Create: `packages/chrome/public/manifest.json`
- Create: `packages/chrome/src/{content.ts,background.ts}`
- Modify: `packages/core/package.json`（vite lib 构建，供 chrome 引用源码而非产物）

**Interfaces:**
- Consumes: core 的 `renderMarkdown/hydrateMermaid/decodeText/applyTheme/createTocPanel`（源码级依赖，构建时打包进 iife）。
- Produces（消息协议，Task 11 依赖）:
  - content→background：`{ type:'fetchFile', url:string }` → 回 `{ ok:true, bytes:ArrayBuffer } | { ok:false, error:string }`。
- manifest 固定内容：
```json
{ "manifest_version":3, "name":"mdmo", "version":"0.1.0",
  "host_permissions":["file:///*"],
  "content_scripts":[{"matches":["file:///*/*.md","file:///*/*.markdown"],
                      "js":["content.js"],"css":["content.css"],"run_at":"document_idle"}],
  "background":{"service_worker":"background.js"} }
```
- 构建固定：`vite.content.config.ts` lib 模式入口 `src/content.ts`，`entryFileNames:'content.js'`、`cssCodeSplit:false`（产物 `content.css`）、`assetsInlineLimit: 100_000_000`（KaTeX 字体内联 data URI——content css 的相对字体 URL 会按页面 file:// 解析，必须内联）；`vite.config.ts` 负责后续 html 页面（Task 11）并拷贝 `public/`。

- [ ] **Step 1: 写构建配置与 manifest**（按上述固定值）
- [ ] **Step 2: 实现 `background.ts`**：`onMessage` 处理 `fetchFile`（SW 上下文 `fetch(fileUrl)` → `arrayBuffer()`；异常回 error）；**无任何写入类 API 调用**。
- [ ] **Step 3: 实现 `content.ts`**：`location.href` 匹配 `.md` → 发 `fetchFile` → `decodeText` → `renderMarkdown(src, { baseUrl: location.href })` → 整文档替换（`document.documentElement.innerHTML = `：head 注 `applyTheme(document,'auto')` 所需 meta + body class `mdmo`）→ `hydrateMermaid(document.body,'<按 matchMedia>')` → `createTocPanel(toc)` 挂 body 末尾 → 点击委托：`a[data-mdmo-href]` 非外链由浏览器默认导航接管（href 已是绝对 file:// URL，无需拦截）。
- [ ] **Step 4: 构建验证** — Run: `pnpm --filter @mdmo/chrome build` → Expected: `dist/` 含 `manifest.json`、`content.js`、`content.css`、`background.js`，且 `content.js` 无外部 import。
- [ ] **Step 5: 手动验证清单**（chrome://extensions 加载 dist + 开 file 访问）：`samples/full.md` 渲染完整（表格/公式/mermaid 图/高亮/TOC 按钮）、`samples/gbk-sample.md` 无乱码、`sample-image.png` 显示、点 `gbk-sample.md` 链接跳转并被接管、明暗跟随系统。
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat(chrome): content script 接管 file:// md 渲染主路线"`

---

### Task 11: Chrome 权限引导双通道 + popup

**Files:**
- Create: `packages/chrome/src/guide/{index.html,main.ts}`、`packages/chrome/src/popup/{index.html,main.ts}`
- Modify: `packages/chrome/src/background.ts`（onInstalled）、`packages/chrome/public/manifest.json`（action）、`packages/chrome/vite.config.ts`（html 入口）

**Interfaces:**
- Consumes: Task 10 的 background service worker。
- Produces: 完整可分发的 dist（无图标——上架时再补，manifest 不写 icons 字段是合法的）。

- [ ] **Step 1: 实现 guide 页**：文案固定四步——打开 `chrome://extensions` → 找到 mdmo → 详情 → 开启「允许访问文件网址」→ 刷新已打开的 md 标签。附一键按钮 `chrome.tabs.create({ url: 'chrome://extensions/?id=' + chrome.runtime.id })`。
- [ ] **Step 2: 实现 popup**：状态行 = `chrome.extension.isAllowedFileSchemeAccess()` 结果（已开启/未开启 + 对应绿色/橙色标记），未开启时放「打开引导页」按钮，已开启时显示「在当前页试用」提示。
- [ ] **Step 3: background 加 `onInstalled`**：`details.reason === 'install'` 且 `!isAllowedFileSchemeAccess()` → `chrome.tabs.create({ url: 'guide.html' })`。manifest 加 `"action": {"default_popup": "popup.html"}`。
- [ ] **Step 4: 构建验证** — build 后 dist 含 `guide.html`、`popup.html` 且 manifest 引用一致。
- [ ] **Step 5: 手动验证清单**：全新加载（关掉 file 访问）→ 自动弹引导页；popup 显示未开启状态 → 按引导开启 → popup 变绿；md 文件渲染正常。
- [ ] **Step 6: Commit** — `git commit -am "feat(chrome): 权限引导双通道（onInstalled 引导页 + popup 状态）"`

---

### Task 12: VSCode webview 前端

**Files:**
- Create: `packages/vscode/{package.json,tsconfig.json,vite.config.ts,esbuild.mjs}`
- Create: `packages/vscode/webview/{index.html,src/main.ts}`、`packages/vscode/src/protocol.ts`

**Interfaces:**
- Consumes: core 公共 API。
- Produces（协议常量，Task 13 依赖；双方各自 import 或复制此 union）:
```ts
// packages/vscode/src/protocol.ts
export type HostToWebview =
  | { type: 'update'; text: string; baseUrl: string; theme: 'light' | 'dark' }
  | { type: 'assetsResolved'; uris: string[] }              // 与 webview 上报 refs 按下标对齐
export type WebviewToHost =
  | { type: 'ready' }
  | { type: 'assets'; refs: string[] }                      // 绝对 file:// 路径数组
  | { type: 'openMd'; path: string }                        // 绝对路径
  | { type: 'openExternal'; url: string }
```
- webview 渲染流程固定：收到 `update` → `renderMarkdown(text, { baseUrl, resolveAssetPath: 占位符闭包收集 })` → 写入 DOM → `hydrateMermaid(root, theme)` → 有占位符则 post `assets` → 收 `assetsResolved` 按下标补 `img.src`。
- 点击委托固定：`a[data-mdmo-href]` → 绝对化为路径；`.md/.markdown` 结尾 → `openMd`，否则 http/https → `openExternal`，均 `preventDefault`。

- [ ] **Step 1: 写 protocol.ts 与 index.html**（引 vite 入口 main.ts）
- [ ] **Step 2: 实现 main.ts**（按上述固定流程；`acquireVsCodeApi()` 取 postMessage 通道）
- [ ] **Step 3: 构建验证** — vite 配置 `build.outDir:'../media/webview'`；Run: `pnpm --filter @mdmo/vscode build:webview` → Expected: `media/webview/{index.html,assets/*}` 存在且含字体资产。
- [ ] **Step 4: Commit** — `git commit -am "feat(vscode): webview 渲染前端与通信协议"`

---

### Task 13: VSCode 扩展宿主接线 + 端到端

**Files:**
- Modify: `packages/vscode/package.json`（contributes）、`packages/vscode/esbuild.mjs`
- Create: `packages/vscode/src/extension.ts`
- Create: `.vscode/{launch.json,tasks.json}`（F5 一键调试）

**Interfaces:**
- Consumes: Task 12 协议；core 公共 API 不直接使用（渲染全在 webview，宿主只搬运文本与资产 URI）。
- Produces: 命令 `mdmo.openPreview`；面板注册表 `Map<uriString, { panel, docUri, timer }>`。
- package.json contributes 固定：
```json
{ "activationEvents": [], "engines": { "vscode": "^1.85.0" }, "main": "./out/extension.js",
  "contributes": { "commands": [{ "command": "mdmo.openPreview", "title": "mdmo: 打开预览", "category": "mdmo" }],
    "menus": { "editor/title": [{ "command": "mdmo.openPreview", "when": "resourceLangId == markdown" }] } } }
```
- CSP 模板固定：`default-src 'none'; style-src ${cspSource} 'unsafe-inline'; img-src ${cspSource} data:; font-src ${cspSource}; script-src ${cspSource}`。

- [ ] **Step 1: esbuild.mjs**：`src/extension.ts` → `out/extension.js`（cjs、external:['vscode']）；package.json scripts：`build` = esbuild + vite（webview）两步。
- [ ] **Step 2: 实现 extension.ts**：activate 注册命令；`openPanel(uri)`：同 URI 已有面板则 reveal，否则 `createWebviewPanel`（`retainContextWhenHidden:true`、`enableScripts:true`），`webview.html` = 引 `asWebviewUri(media/webview/index.html)` 资源 + CSP 模板的壳；`onDidReceiveMessage` 路由（`assets` → refs 逐个 `asWebviewUri(Uri.file(ref))` 回 `assetsResolved`；`openMd` → `vscode.open` 后执行 `mdmo.openPreview`；`openExternal` → `env.openExternal`）；`onDidChangeTextDocument`（过滤本 doc）去抖 300ms post `update`；`onDidChangeActiveColorTheme` 广播主题；panel `onDidDispose` 清注册表与 timer；**无任何文件写入调用**。
- [ ] **Step 3: 写 launch/tasks**（F5：preLaunchTask 跑根 `pnpm build`，launch 打开扩展开发宿主）
- [ ] **Step 4: 构建验证** — Run: `pnpm build` → Expected: `packages/vscode/out/extension.js` 与 `media/webview/` 均产出。
- [ ] **Step 5: F5 手动验证清单**：命令面板/编辑器标题按钮打开 `samples/full.md` 预览（全功能渲染 + TOC）；改文本 300ms 后自动刷新；同时开 `full.md` 与 `gbk-sample.md` 两个面板互不干扰；点 `gbk-sample.md` 链接跳转并开新预览；`sample-image.png` 显示；切 VSCode 明暗主题预览跟随；GBK 文件无乱码；断网状态全部可用。
- [ ] **Step 6: Commit** — `git add -A && git commit -m "feat(vscode): 扩展宿主接线（每文件面板/资产映射/实时刷新）与端到端验证"`

---

### Task 14: 终验收（对照 spec 验收方式逐条）

**Files:**
- Create: `docs/superpowers/plans/2026-12-27-acceptance.md`（验收记录）

- [ ] **Step 1: 跑全量测试** — `pnpm test` → Expected: 全 PASS（含快照）
- [ ] **Step 2: 断网验收**：两个宿主在断网下按 Task 10/13 清单复验核心功能。
- [ ] **Step 3: 反目标复查**：全仓 grep 确认无 CDN URL、无 fs/downloads 写调用、typographer 为 false。
- [ ] **Step 4: 一致性目测**：`samples/full.md` 两端并排对比（结构、配色、公式、mermaid、高亮）。
- [ ] **Step 5: 记录与 Commit**：验收记录落盘；发现的小缺陷当场修复并补测试。`git commit -m "chore: v1 终验收记录"`
