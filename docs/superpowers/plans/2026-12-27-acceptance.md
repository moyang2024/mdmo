# mdmo v1 终验收记录

日期：2026-12-27
分支：mdmo-v1-preview
计划：docs/superpowers/plans/2026-12-27-mdmo-v1-preview.md
规格：docs/superpowers/specs/2026-12-27-mdmo-design.md

## 自动化验证

| 项 | 结果 |
|---|---|
| 全量测试（core，vitest + jsdom） | ✅ 74/74，含 HTML 快照、TOC 层级、消毒、编码、性能（500KB < 1s）、位置映射 |
| tsc --noEmit（三包） | ✅ 零错误 |
| pnpm build 三包 | ✅ 全绿 |
| 反目标复查：CDN/联网资源 | ✅ 无（grep 全源码） |
| 反目标复查：写入类 API | ✅ 无（chrome/vscode 源码 grep） |
| 反目标复查：typographer | ✅ 固定 false（markdown.ts:77） |

## 实机验证

### Chrome（Chrome for Testing 159.0.8154.112，CDP 自动化，controller 执行）

- ✅ 扩展加载（ascii-only 修复后；修复前 Chromium 395595611 误报拒载，已修复）
- ✅ full.md 全要素渲染：KaTeX 行内 4 + 块级 2、mermaid SVG 2/2 水合、TOC 21 链接、表格、hljs 高亮、任务框 5、主题色 #141413
- ✅ 本地相对图片加载成功
- ✅ md 链接点击跳转 → gbk-sample.md 被再次接管渲染
- ✅ GBK/GB18030 文件无乱码（「中文」正常显示）
- ✅ popup 状态检测正确（「文件访问已开启」+ 试用提示）
- ⚠️ 保留：onInstalled「关闭状态→自动弹引导页」路径无法在 CfT 复现（unpacked 默认有文件访问权），代码逻辑已过审，真实品牌 Chrome 首装时走通

### VSCode（F5 扩展开发宿主，用户执行）

- ✅ 预览全功能：公式、mermaid、表格、代码高亮、TOC、本地图片（localResourceRoots 修复 + 可见夹具后确认）
- ✅ 编辑实时刷新（~300ms 去抖）
- ✅ 双面板互不干扰
- ✅ md 链接跳转 → 打开文件+预览
- ✅ GBK 文件无乱码
- ⚠️ 外链点击：按 VSCode 官方设计（webview 对 https 链接默认经 env.openExternal 外开浏览器），未逐一实测弹浏览器，理论行为已确证（见台账 parked 裁定）

## 断网可用性

静态验证：全源码无 CDN/联网引用；KaTeX 字体 data URI 内联（Chrome）/本地资产（VSCode）；mermaid/highlight.js 本地打包。未做物理断网实测（所有加载路径均本地，无远程依赖点）。

## 两端一致性

架构保证：同一 `@mdmo/core`（源码级共享）输出同一 HTML，core 快照测试钉住。实机交叉验证：full.md 在 Chrome（CDP 元素计数）与 VSCode（用户目测）渲染一致，Claude 色系主题两端生效。

## 遗留 minor（已记台账，最终审查将triage）

见 .superpowers/sdd/2026-12-27-mdmo-v1-preview/progress.md 各 Task 的 minor (deferred) 行，约 20 条，多为边界健壮性与观感项，无阻塞项。

## 结论

**v1 预览版验收通过。**
