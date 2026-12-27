# mdmo 设计文档

日期：2026-12-27
状态：待确认

## 意图与背景

mdmo 是一个 Markdown 预览工具集，目标是**在浏览器和编辑器里获得完全一致的高质量 Markdown 渲染体验**：

- 在 Chrome 里直接打开本地磁盘的 `.md` 文件（`file://` 协议）时，自动渲染成排版精美的页面，而不是纯文本。
- 在 VSCode 里通过自定义 WebView 面板预览 Markdown，**不使用** VSCode 自带的预览。

一致性的来源是架构：两个宿主共享同一个渲染内核 `packages/core`（一份解析逻辑 + 一套样式）。后续的所见即所得编辑功能也将构建在 core 之上，两边共享。

## 目标

1. Chrome（MV3）：打开本地 `.md` / `.markdown` 文件自动渲染；支持 GFM 表格、任务列表、删除线；代码块语法高亮；KaTeX 数学公式；mermaid 流程图/图表；本地图片相对路径解析；标题目录（TOC）。
2. 文件编码：支持 UTF-8（含 BOM）与 **GBK/GB18030**（Windows 中文环境常见），Chrome 侧做编码探测。
3. md 间跳转：预览中指向其他本地 `.md` 的相对链接可点击，跳转后自动渲染（Chrome 侧形成本地 wiki 式浏览；VSCode 侧打开目标文件及其预览面板）。
4. VSCode：自定义 WebView 面板预览，命令面板 + 编辑器标题按钮触发；文件修改实时刷新；**每个文件一个独立面板**（与内置预览行为一致）。
3. 明暗主题：跟随系统（Chrome）/ 跟随 VSCode 主题；配色采用 **Claude Code 官网的风格**（暖米色/奶油底、暖炭黑文字、赤陶橙强调色、等宽字体点缀、终端质感），明暗两套均按此色系。
4. **两个宿主渲染结果像素级一致**——同一文件、同一主题下输出相同的 HTML 结构与样式。
5. 所有资源（KaTeX 字体、mermaid、highlight.js、样式）**本地打包**，不依赖 CDN，断网可用。

## 非目标（本期不做）

- 任何编辑功能（包括所见即所得）——只预览。
- 渲染网络上的 md 文件（http/https）——仅本地磁盘文件。
- 接管 VSCode 默认编辑器（`.md` 双击仍进文本编辑器，自定义预览是独立面板）。
- 导出 PDF / HTML。
- Chrome 插件设置页（主题手动切换等）——v1 跟随系统即可。
- 增量/按需渲染优化——v1 全文重渲染 + 去抖即可，百 KB 级文档流畅为目标。
- 商店上架流程（Chrome Web Store / VSCode Marketplace）——v1 本地安装使用。**上架是明确的后续目标**：上架动作本身本期不做，但权限申请、`web_accessible_resources` 暴露范围等从第一天就按可过审标准收敛，避免届时返工。

## 反目标（即使技术上做成了也算失败）

- 两个宿主渲染不一致（没有真正共享 core，各写一套）。
- 渲染管线丢失「渲染元素 ↔ 源码位置」的映射能力——未来编辑依赖它。
- 预览过程以任何方式写入或修改用户的 md 文件。
- 引入运行时联网依赖（CDN script、在线字体）。

## 约束

- Chrome 采用 Manifest V3；用户须在 `chrome://extensions` 手动开启「允许访问文件网址」——装好后首次使用给出引导提示。
- VSCode WebView 默认有严格 CSP，资源须走 `asWebviewUri`；KaTeX 字体、mermaid、图片都要按此规则加载。
- mermaid 渲染是异步的，core 的 API 设计须兼容异步渲染结果注入。
- 主要目标平台 Windows（用户环境），但不写死 Windows 专有逻辑。
- 工具链：pnpm workspaces monorepo，TypeScript，Vite 构建（Chrome 与 VSCode WebView 前端共用构建方式），core 用 vitest 做单元测试。

## 用户已定的决策

| 决策 | 内容 |
|------|------|
| Chrome 场景 | 预览本地磁盘 md 文件 |
| VSCode 形态 | 完全自定义 WebView 面板，不用自带预览 |
| 渲染一致性 | 两端完全一致，共享 core |
| 功能集 | 代码块、表格、数学公式（KaTeX）、流程图（mermaid） |
| 视觉风格 | Claude Code 官网配色（暖米色/炭黑/赤陶橙、等宽点缀） |
| VSCode 面板模型 | 每文件一个独立面板（同内置预览） |
| md 间跳转 | 支持：相对链接可点击，跳转后自动渲染 |
| 文件编码 | 须支持 GBK/ANSI 编码文件（UTF-8 + GB18030 探测） |
| 分发方式 | v1 本地安装使用；**后续计划上架官方商店**，架构预留过审条件 |
| 后续方向 | 所见即所得编辑（Typora 式，非分栏） |

## 架构

```
mdmo/
├── packages/
│   ├── core/       # 渲染内核：markdown-it 管线 + 主题 CSS + 资产解析钩子
│   ├── chrome/     # MV3 插件（content script 接管 file:// 的 md）
│   └── vscode/     # VSCode 插件（extension host + webview 前端）
└── samples/        # 测试样例 md（代码块/公式/mermaid/图片/表格）
```

### packages/core

- 解析器：markdown-it + GFM 全家桶插件（表格、任务列表、删除线、自动链接）。
- 内嵌原生 HTML：开启渲染（`html: true`），输出统一经 **DOMPurify** 消毒（放行 `<details>`、`<kbd>`、`<br>` 等安全标签；`<script>`、事件属性、`<iframe>` 一律剔除）。消毒在 core 内做，保证两端行为一致。
- **关闭 typographer**（智能引号/破折号等）：它会改写文字内容，与位置映射和未来编辑的往返保真冲突。
- 代码高亮：highlight.js 或 Shiki（倾向 highlight.js：同步渲染、体积小，利于将来内嵌编辑器；由实现者最终定夺并说明理由）。
- 数学公式：markdown-it-texmath 或同类 + KaTeX。
- 图表：mermaid，以异步「后处理注入」方式集成——`render()` 先输出占位，随后 hydration 阶段替换为图。
- 图片路径：core 不直接解析磁盘路径，而是暴露 `resolveAssetPath(ref, baseUrl)` 钩子，由宿主注入实现（Chrome 用 file:// 绝对化；VSCode 用 asWebviewUri）。
- 链接处理：同样经钩子改写——指向 `.md`/`.markdown` 的相对链接由宿主标记为「可跳转」（Chrome 改写为绝对 file:// URL；VSCode 转为 postMessage 动作），外链原样保留。
- TOC：从标题 token 提取层级与锚点，`render()` 返回结构化 TOC 供宿主渲染侧边栏或悬浮目录。
- 主题：单一 CSS 文件 + CSS 变量，`data-theme="light|dark"` 与 `prefers-color-scheme` 双通道。色系取自 Claude Code 官网：暖米色底（浅色约 `#FAF9F5`/深一档 `#F0EEE6`）、暖炭黑文字（约 `#141413`）、赤陶橙强调色（约 `#D97757`）、代码块深底、等宽字体点缀；实现时以官网实际取色为准提炼成 CSS 变量。
- **位置映射**：渲染管线保留 markdown-it token 的 `map` 信息（行号），为未来编辑留口子；本期不暴露完整 API。

### packages/chrome

- MV3 content script，match `file://` 下 `.md` / `.markdown`；外加 background service worker 与 popup。
- **文本获取不走 DOM**：页面文本已被浏览器按固定编码解码，GBK 文件会变乱码且无法恢复。正确路径：content script 通过消息让插件上下文（service worker）`fetch` 该 file:// URL 拿**原始字节**，按探测结果解码（顺序：BOM → UTF-8 严格解码尝试 → 失败回退 GB18030）→ core 渲染 → 整页替换。DOM 文本仅作降级方案。
- 本地图片：优先直接改写为绝对 `file://` URL（同源页面可加载）；若 Chrome 安全策略拦截，降级方案是经插件上下文 fetch 后转 data URL 内联。
- md 相对链接改写为绝对 file:// URL，点击即导航到目标文件并被再次接管，形成连续浏览。
- 权限引导双通道：`onInstalled` 时检测 `isAllowedFileSchemeAccess`，未开启则自动打开引导页；popup 中常驻状态检查与一键指引。引导页说明开启步骤（chrome://extensions → 详情 → 允许访问文件网址）。
- ⚠️ **首个 spike（实现前必做）**：实测当前 Chrome 打开本地 `.md` 的默认行为是内联显示纯文本还是直接触发下载。若为下载，content script 主路线不成立，须改走 `chrome.downloads` 事件拦截等替代方案——此风险已知，spike 结论决定 Chrome 侧具体路线。
- 权限最小化：仅申请 `file://` 相关最小集，`web_accessible_resources` 只暴露引导页与必要静态资源，符合后续上架审核标准。

### packages/vscode

- 命令 `mdmo.openPreview`：命令面板 + 编辑器标题按钮（markdown 文件时显示）。
- **每个文件一个独立面板**（按 URI 管理），与内置预览行为一致；面板开启后由 `onDidChangeTextDocument` 实时重渲染（去抖）。
- 文本解码由 VSCode 宿主完成（天然支持 GBK 等编码），webview 只接收解码后的文本。
- 本地图片：解析为 webview 资源 URI；KaTeX 字体同样走 `asWebviewUri`。
- md 相对链接：postMessage 通知宿主打开目标文件并自动打开其预览面板。
- 主题：读取 `window.activeColorTheme.kind` 推送 light/dark。

### 未来编辑（本期只留口子）

- core 保持位置映射（见上）。
- 届时预计在 core 引入 Milkdown（ProseMirror 系 markdown 所见即所得框架），宿主侧改动预期很小。

## 留给实现者的部分

- markdown-it 插件清单的最终确定（anchor、footnote、mark 等可选项）。
- highlight.js vs Shiki 的最终选择（附理由）。
- TOC 的具体 UI 形态（侧栏/悬浮/隐藏）。
- Chrome 与 VSCode 的图标、名称文案、marketplace 描述。
- 具体 CSP 字符串、去抖时长等工程细节。
- samples 样例文件的扩充。

## 验收方式

「两端一致」由共享 core 架构天然保证（同一份代码输出同一份 HTML）；验证方式为 **core 的 HTML 快照测试**（vitest）+ 人工目测，不搭建跨宿主自动化像素 diff 工具。

1. `samples/` 中的全功能样例（代码块含 10+ 语言、KaTeX 行内/块级公式、mermaid 流程图/时序图、GFM 表格、任务列表、本地相对路径图片、内嵌安全 HTML、深嵌套标题）在 Chrome 与 VSCode 中渲染结果一致。
2. UTF-8 与 GBK/GB18030 编码的样例文件在两端均正确渲染，无乱码。
3. Chrome 中点击指向另一本地 `.md` 的链接可跳转并渲染；VSCode 中同样跳转并打开预览面板。
4. 断网状态下全部功能可用。
5. VSCode 中边改边看实时刷新；多文件各自面板互不干扰。
6. Chrome 中未开「允许访问文件网址」时给出可用引导。
7. 实现前置 spike 已完成：确认 Chrome 打开本地 `.md` 的默认行为，并据此确定接管路线。
