# ECharts 数据图通道设计

日期：2026-12-30 · 状态：已与需求方对齐（沙箱 iframe 架构，2026-12-30 定稿），待实现

## 意图与背景

mdmo 的图型通道现只有 mermaid，长于关系图（流程/时序/ER/状态…），数据图仅 pie/gantt/xy 少数几样且表现力弱。ECharts 是数据图事实标准，官网 gallery 数百个示例本质都围绕一个 `option` 配置对象；其 tooltip、dataZoom、动画等内建交互是静态 SVG 无法提供的。本设计新增 ` ```echarts ` 作为**第二条图型通道**，分工明确：关系图归 mermaid（不动），数据图归 echarts。

完整 JS 能力（可写函数）是需求方在「JSON 子集」与「完整 JS」两案中明确选定的方向；随后 builder 检查指出完整 JS 在扩展隔离世界执行时围栏代码可触达扩展 API（借 SW 消息读本地文件、改扩展设置），需求方据此选定**沙箱 iframe 架构**（决策 4）——隔离问题由架构连根拔除，而非遮蔽补救。

## 可行性实证（2026-12-30 探针，`%TEMP%\mdmo-echarts-probe\`）

**沙箱探针（运作依据，全绿）**——最小扩展：manifest 声明 `content_security_policy.sandbox` + `sandbox.pages`，`sandbox.html` 经 WAR 嵌入 file:// 页的 `sandbox="allow-scripts"` iframe：

- 沙箱页内 `new Function` / `eval` / 含箭头函数的表达式**全部可用**（sandbox CSP `'unsafe-eval'` 生效）
- **`chrome.runtime` 缺席**——声明沙箱页后扩展 API 彻底剥离
- `parent.document` → `SecurityError`（不透明源，宿主页不可达）
- 两个 manifest 坑：① sandbox CSP 值不带 `sandbox` 指令 → **安装期拒载**（"Invalid value for 'content_security_policy.sandbox'"）；② 只写 CSP 不声明 `sandbox.pages` → **静默不生效**（页面仍是普通扩展页吃默认 CSP，`chrome.runtime` 还在——探针实测走过这个弯路）

**VSCode 侧待验**（F5 验收项）：webview 内 iframe 指向资源 URI，沙箱文档**自带 meta CSP**（`script-src 'self' 'unsafe-eval'`）生效性——webview 资源文档无扩展 manifest CSP 包裹，meta 应为权威，需实测确认。

**早前隔离世界探针（历史，已被沙箱方案取代）**：isolated world 内 eval 可用——它促成了完整 JS 方向，但执行路径最终不经过它。

## 安全模型（沙箱隔离，探针实证）

` ```echarts ` 围栏代码在**声明沙箱页**中执行：不透明源 iframe（`sandbox="allow-scripts"`，无 `allow-same-origin`）、扩展 API 缺席、宿主 DOM 不可达、CSP 只允许本地脚本 + eval。围栏代码能触达的只有：沙箱文档自身、echarts 库、init 消息里父页给的主题 token 与图源。README 声明口径：「echarts 围栏代码在无扩展 API、无宿主页访问能力的沙箱中执行」——如实且强于裸 eval。

## 目标

- ` ```echarts ` fence 渲染为交互式 ECharts 图表，内建交互（tooltip/dataZoom/动画）原样保留。
- **官网示例粘贴即用**：gallery 两种写法（旧版全脚本带 `myChart.setOption`、新版纯 option 对象）+ 最简 JSON 三档全吃（合同见下）。
- 全图型：option 透传即全覆盖（echarts core 全系 2D 图）。
- **围栏代码沙箱隔离**（上述安全模型，架构级保证）。
- 明暗主题双套注册，复用 mermaid 的 12 槽分类色板；主题切换走既有整页重渲机制。
- 两宿主一致：协议与求值逻辑在 core，宿主只接资产 URL 与挂载点。
- 懒加载：echarts 为**独立静态资产**（不内联 content.js），文档无 echarts 围栏则资产与库永不加载。
- 宽度自适应（ResizeObserver + 沙箱内 `window.resize`）；高度按合同显式给出。

## 非目标（本期不做）

- echarts tree-shaking / 按需注册（独立资产全量打包，~1MB 接受）
- echarts-gl / 3D 图（另一包体量级，场景少）
- 图表导出图片、配置持久化
- fence 别名（`chart`/`echarts5` 之类）
- 失败时的猜测性降级渲染（失败就给错误面板，不猜）
- 运行时热换主题（整页重渲已覆盖，与 mermaid 同纪律）

## 反目标（出现即失败）

- **围栏代码跑在宿主世界**——只准在声明沙箱页内求值；严禁 isolated world / webview 主上下文 eval 围栏源码
- **CDN / 远程资源**——echarts 本地捆绑；沙箱 CSP 只放本地脚本 + eval，不放远程源（完全离线立场）
- **单图失败拖垮整页水合**——沙箱结构上天然 per-chart 隔离；父页不得让单图失败中断后续图与灯箱挂载
- **失败静默**——必须有可见错误面板
- **沙箱页直连扩展 API**——声明沙箱页已使其缺席，不得通过消息通道为沙箱新增能力面

## 约束

1. **共享内核**：`packages/core/src/echarts.ts`（fence 分流、占位、postMessage 协议、错误面板、主题 token）+ 沙箱 bootstrap（`sandbox-main.js`：三档合同求值、shim、echarts init 包装）也归 core——两宿主打包**同一份**沙箱资产（`sandbox.html` + `sandbox-main.js` + `echarts.umd.js`）。`index.ts` 导出 `hydrateEcharts(root, theme, assets)`，`assets` 含沙箱页 URL（宿主各自解析：Chrome `chrome.runtime.getURL`、VSCode `asWebviewUri`）。
2. **Chrome manifest 变更（本次唯一 manifest 触碰点）**：`content_security_policy.sandbox` + `sandbox.pages` + `web_accessible_resources`（沙箱资产，`matches: ["file:///*"]`）；**无新权限**。两个坑见实证节。
3. **VSCode webview CSP**：加 `frame-src ${cspSource}`（iframe 指向资源 URI）；**无需**给 webview 主文档加 `'unsafe-eval'`（eval 在沙箱页内）。
4. **fence 分流**：highlight.ts 现有分流追加——info **首词**为 `echarts` 即命中（mermaid 是整串严格相等；echarts 要支持 meta），meta 从 info 余部解析（本期仅 `height=<px>`）。
5. **主题色板共享**：mermaid.ts 的 `CATEGORICAL` 抽到共享模块（如 `palette.ts`），mermaid/echarts 共用；「勿重排、勿增删、改动必重跑 dataviz 六检」纪律沿用。
6. **echarts 版本**：最新稳定 6.x（builder 核实版本与 API；`registerTheme`/`init`/`setOption` 契约 v5→v6 稳定）。
7. **renderer `canvas` 缺省**（作者在 option/init 显式给参时优先其值）：沙箱架构下灯箱是全新 iframe 重新水合，静态克隆约束不复存在，canvas 的性能面 expansive；jsdom 单测只测 `sandbox-main.js` 求值逻辑层（注入 fake `document`/`echarts`），不测真渲染。
8. **content 产物 ascii-only**：既有 `codegen.asciiOnly` 保证；沙箱资产同纪律。
9. **测试**：core vitest + jsdom（求值逻辑层）；Chrome CfT + CDP 实测；VSCode F5 手测（项目既定流程）。

## 已敲定的决策

| # | 决策 | 来源 |
|---|------|------|
| 1 | 完整 JS（eval 执行文档代码），否决 JSON 子集 | 需求方（2026-12-30） |
| 2 | 全脚本仿真合同：`echarts` 全局 + `document.getElementById` shim + 三档兜底 | 需求方认可方向（2026-12-30） |
| 3 | 安全模型 = 沙箱隔离（探针实证：扩展 API 缺席、宿主页不可达），README 如实声明 | 需求方选定架构后的自然结论（2026-12-30） |
| 4 | **沙箱 iframe 架构**：围栏代码只在声明沙箱页内求值（取代「chrome 遮蔽 + 声明」方案） | 需求方（2026-12-30，Q4 放大事实知情后） |
| 5 | echarts 独立静态资产（`sandbox.html` + `sandbox-main.js` + `echarts.umd.js`），不内联 content.js；无围栏不加载 | 沙箱架构自然结果，builder 确认 |
| 6 | renderer canvas 缺省，作者显式参数优先 | builder（决策 11 改判后克隆约束消失） |
| 7 | 高度显式化：fence meta `height=<px>`，缺省 **360px** | builder：echarts 无内在高度，必须显式 |
| 8 | 失败 = 错误面板（错误消息 + 可折叠源码，父页渲染、主题变量着色），不影响后续图 | builder：mermaid 整体 reject 教训的反转 |
| 9 | echarts-gl / 3D 不做 | builder |
| 10 | VSCode webview CSP 加 `frame-src`（不加 `unsafe-eval`）；Chrome manifest 加沙箱声明 + WAR（无新权限） | 沙箱架构的接线形态（2026-12-30） |
| 11 | 灯箱 = 全新沙箱 iframe 重新水合同一图源，**全交互保留**（取代静态克隆——mermaid 灯箱仍静态克隆，两通道行为各异是架构差异，可接受） | 沙箱架构自然结果（2026-12-30） |
| 12 | 主题切换 = 整页重渲（既有机制），echarts iframe 随 DOM 重建、按新主题重新水合 | 惯例 |
| 13 | shim `getElementById` **查无此 id 即返回本图容器**（否决 strict 白名单：官网惯用 `main`，白名单会废掉最常见粘贴形态） | builder 检查缺口 Q1（2026-12-30） |
| 14 | `echarts` 注入为透传包装（仅 `init` 注入 renderer/theme 缺省，作者显式参数优先）+ `registerTheme('default')` 双保险——裸命名空间下裸 `init(dom)` 是无主题 canvas | builder 检查缺口 Q2（2026-12-30） |
| 15 | ~~core 实例注册表 dispose~~ → **不再需要**：iframe 出 DOM 即整个 JS 宇宙销毁，重渲天然无泄漏 | 沙箱架构取代（builder 检查缺口 Q3 的架构级解答） |
| 16 | ~~chrome 参数遮蔽~~ → **不再需要**：声明沙箱页探针实测 `chrome.runtime` 缺席；README 口径改为沙箱隔离事实 | 沙箱架构取代（builder 检查缺口 Q4 的架构级解答） |

## 合同规格（fence 内容语言）

三档全吃，按兜底顺序：

````md
<!-- 档③：纯数据（JSON 或 JS 对象字面量，无函数） -->
```echarts
{ "xAxis": {...}, "series": [{ "type": "bar", "data": [...] }] }
```

<!-- 档②：官网新版式——语句 + option 变量收尾（可含箭头函数 formatter） -->
```echarts height=240
const xData = [...]
const option = { tooltip: { formatter: p => `${p.name}: ${p.value}` }, ... }
```

<!-- 档①：官网旧版式——全脚本，自调 setOption -->
```echarts
const dom = document.getElementById('main')
const myChart = echarts.init(dom)
myChart.setOption({ ... })
```
````

**求值环境**（在沙箱页内）：`new Function('echarts', 'document', 源码)` 参数注入——

- `echarts` 为真模块命名空间的**透传包装**：Proxy 转发全部成员，仅包装 `init`——作者未显式给 renderer 时注入 `canvas`、未显式给 theme 时注入当前 mdmo 主题，作者显式参数一律优先。另做 `registerTheme('default', …)` 双保险。
- `document` 为沙箱文档的 shim：真 document 命中即原样透传；**查无此 id（null）一律返回本图容器 div**（官网惯用 `getElementById('main')` 由此落进沙箱内预置容器）。

**执行与兜底**：源码**单遍执行**（函数体尾接 `return typeof option !== "undefined" ? option : undefined`），不做插桩重跑。一次执行内判定：容器上发生过 `setOption` → 完成（档①）；返回值为对象 → 代其 init+set（档②）；否则且源码未 throw → 以表达式再求值一次（档③，JSON/对象字面量）。脚本体 throw 或全路失败 → postMessage 报错给父页 → 父页错误面板，**后续图不受影响**（shim 兜底后，官网形态不再因 `init(null)` 抛错）。

**父页 ↔ 沙箱协议**：父→iframe `init`（图源、主题 token、height）；iframe→父 `rendered` / `error`（消息形状 builder 定；iframe 侧 origin 为 `"null"`，父页按消息形状校验而非 origin）。

## 交互规格

- **三态**：占位（渲染期，按 meta/缺省高度的空容器 + 居中加载指示，主题色）/ 就绪（iframe 接管容器，内部图表渲染）/ 失败（错误面板：错误消息 + 可折叠源码）。占位与失败态视觉细节 builder 定，须走 `--mdmo-*` 主题变量。
- **主题切换**：整页重渲（既有机制），iframe 随 DOM 重建、按新主题 init。
- **宽度自适应**：父页容器 ResizeObserver 或沙箱内 `window.resize`（iframe 宽随容器，内部 echarts 自动 resize），builder 取自然者。
- **灯箱**：全新沙箱 iframe 重新水合同一图源，全交互保留（决策 11）。
- **tooltip 等内建交互**：沙箱内原样可用，是本通道的核心价值。

## 留给 builder 的

- 协议消息形状与握手时序（init/rendered/error、超时兜底）
- 沙箱资产打包落点（vite 多入口/静态拷贝、两宿主 dist 布局、相对路径解析——VSCode 侧 iframe 内 `<script src>` 相对解析是 F5 验证点）
- sandbox.html 模板（meta CSP、预置 `#container`）与 `sandbox-main.js` 求值逻辑（shim、包装、三档）
- 占位三态的 DOM 结构与 CSS（含加载指示动画、错误面板折叠交互）
- `CATEGORICAL` 抽 `palette.ts` 的落点与 mermaid.ts 改造幅度
- echarts 版本核实、registerTheme 两套主题变量表（暖米底/炭黑字/赤陶橙 + 12 槽分类板，对齐 mermaid 现状）
- jsdom 对 `sandbox-main.js` 求值逻辑的单测方式（注入 fake document/echarts，不测真 iframe）
- 多图水合并发取舍（iframe 并行加载天然安全，首版即可并行）
- 灯箱与 enhanceDiagrams 的接法（echarts 图表按钮 → 新沙箱 iframe 放大重水合）
- 样本页 `samples/echarts.md`（官网示例 3–5 个代表图型 + JSON 最简 + 各档合同 + `getElementById('main')` 官网惯用式 + 失败样本，明暗两套）

## 验收

1. **core vitest**：fence 分流（`echarts` / `echarts height=xxx` / 非 echarts 不误伤）、三档合同求值路径（sandbox-main 逻辑层）、错误回传 → 错误面板渲染、重复 hydrate 幂等（iframe 重建不残留）。
2. **CfT + CDP**：样本页明暗两套截图核对；tooltip 交互存活；主题切换重渲后图表落新主题；灯箱打开且可交互；**安全断言**（围栏内 `chrome.runtime` 缺席、`parent.document` 拒绝、`file://` fetch 拒绝、Network 无 CDN）；manifest 校验通过。
3. **VSCode（F5）**：同套样本手测；**沙箱 meta CSP 生效验证**（含函数样本能出图）；编辑器主题切换跟随。
4. **README**：特性清单补 echarts 通道 + 沙箱隔离声明。
5. **包体**：content.js 增量 ≈ 协议代码（echarts 为独立资产 ~1MB 记录在案），无围栏文档不加载 echarts 资产（Network 核对）。
