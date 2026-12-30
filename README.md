# 墨阳 · Markdown

在浏览器和 VSCode 里获得**完全一致**的高质量 Markdown 渲染——两个宿主共享同一个渲染内核（`packages/core`），一份解析逻辑 + 一套样式。

![预览示例](store/screenshots/chrome-light-fullmd.png)
*上图：[samples/full.md](samples/full.md) 在 Chrome 扩展中的渲染效果。更多截图：[VSCode 浅色](store/screenshots/vscode-light-fullmd.png) · [Chrome 深色](store/screenshots/chrome-dark-fullmd.png) · [VSCode 深色](store/screenshots/vscode-dark-fullmd.png)*

## 特性

- **GFM 全支持**：表格、任务列表、删除线、自动链接
- **代码高亮**：highlight.js（常用语言子集），代码块带语言标签与一键复制
- **数学公式**：KaTeX（行内 `$…$` 与块级 `$$…$$`）
- **流程图/时序图**：mermaid，墨阳 MD 主题色 + 连线流动动画 + 全屏灯箱（缩放/适应窗口）
- **ECharts 数据图表**：```echarts 围栏直写官网示例，交互式渲染、明暗主题跟随
- **编码探测**：UTF-8（含 BOM）与 **GBK/GB18030** 自动识别，中文老文件无乱码
- **md 间跳转**：相对链接点击即跳，本地 wiki 式连续浏览
- **目录（TOC）**：右下角悬浮面板，锚点直达
- **批注模式**：演示画笔（Shift+X 快速开关），圈画重点即用即弃，不存储、关闭即清
- **明暗主题**：跟随系统/编辑器，或手动锁定
- **完全离线**：全部资源本地打包，无任何联网请求

## 安装

### Chrome（开发者模式）

1. `chrome://extensions` → 开启「开发者模式」→「加载已解压的扩展程序」→ 选择 `packages/chrome/dist`
2. 在扩展详情页开启「**允许访问文件网址**」（插件也会在首次使用时引导）
3. 双击/拖入任意 `.md` 文件到浏览器，即刻渲染

### VSCode

- 开发调试：仓库根目录按 **F5**（自动构建并启动扩展开发宿主）
- 正式安装：`cd packages/vscode && pnpm package` 生成 `.vsix` → VSCode「从 VSIX 安装」

打开任意 Markdown 文件 → 编辑器标题栏按钮或 `Ctrl+Shift+P` → 「mdmo: 打开预览」

## 主题

| 环境 | 默认 | 手动切换 |
|---|---|---|
| Chrome | 跟随系统 | 工具栏图标 → popup →「预览主题」三态开关 |
| VSCode | 跟随编辑器主题 | 设置 `mdmo.theme`：auto / light / dark |

## 隐私

mdmo **不收集、不上传任何数据**。仅读取你主动打开的本地文件内容用于渲染，详见 [store/privacy-policy.md](store/privacy-policy.md)。

**ECharts 围栏**：```echarts 围栏内的代码在本扩展打包的沙箱页内执行——没有扩展 API、无法访问宿主页面、也没有网络。但它仍然是执行文档内的代码，打开他人分享的 Markdown 时请知悉。

## 仓库结构

```
packages/core    渲染内核（markdown-it + DOMPurify + highlight.js + KaTeX + mermaid）
packages/chrome  Chrome MV3 插件（content script 接管 file:// 的 md）
packages/vscode  VSCode 插件（每文件一个 WebView 预览面板）
samples/         测试样例（全功能样例 / GBK 样例 / 压力样例）
branding/        图标源文件与商店素材母版
store/           商店上架文案（描述/隐私政策/审核说明）
```

## 开发

```bash
pnpm install
pnpm build   # 三包构建
pnpm test    # core 测试套件（vitest）
node scripts/make-icons.mjs   # 图标重生成（改 branding/*.svg 后）
```

## License

[MIT](LICENSE)

## Credits

- 应用图标字形基于 [Font Awesome Free](https://fontawesome.com) 的 markdown 图标改色（CC BY 4.0，本行即署名要求）
