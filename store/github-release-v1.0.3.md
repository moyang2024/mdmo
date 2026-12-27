# 墨阳 · Markdown v1.0.3

首个公开发布版本。mdmo 在浏览器和 VSCode 里提供**完全一致**的高质量 Markdown 渲染——两个宿主共享同一个渲染内核，一份解析逻辑 + 一套样式。

## ✦ 核心特性

- **完整 GFM**：表格、任务列表、删除线、自动链接
- **代码高亮**：highlight.js 常用语言子集，代码块带语言标签与一键复制
- **数学公式**：KaTeX，行内 `$…$` 与块级 `$$…$$`
- **mermaid 图表**：流程图/时序图，墨阳 MD 主题配色 + 连线流动动画；图表全屏灯箱，支持缩放与适应窗口
- **编码探测**：UTF-8（含 BOM）与 **GBK/GB18030** 自动识别，中文环境的老文件无乱码
- **文档间跳转**：`.md` 相对链接点击即跳，像本地 wiki 一样连续浏览
- **悬浮目录（TOC）**：右下角面板，锚点直达
- **明暗主题**：跟随系统 / 编辑器，也可手动锁定；明暗两套精心调校的配色
- **100% 离线**：全部资源本地打包，无统计、无追踪、无任何远程请求

## ✦ 安装

**Chrome 扩展**（Chrome Web Store 上架审核中，也可从源码加载）：

1. `chrome://extensions` → 开启「开发者模式」→「加载已解压的扩展程序」→ 选择仓库中的 `packages/chrome/dist`
2. 在扩展详情页开启「**允许访问文件网址**」（首次使用时插件也会引导）
3. 双击/拖入任意 `.md` 文件，即刻渲染

**VSCode 插件**：

- VSCode 扩展市场搜「mdmo」直接安装（或 `code --install-extension moyang.mdmo`）
- 或下载本 Release 附件 `mdmo-vscode-v1.0.3.vsix` → VSCode「从 VSIX 安装…」
- 或从源码构建：`pnpm install && pnpm --filter mdmo package`

打开任意 Markdown 文件 → 编辑器标题栏按钮或 `Ctrl+Shift+P` → 「mdmo: 打开预览」

## ✦ 隐私

mdmo 不收集、不上传任何数据。文件内容只在你的设备本地解析渲染，详见[隐私政策](https://github.com/moyang2024/mdmo/blob/main/store/privacy-policy.md)。

## ✦ 附件

| 文件 | 说明 |
|---|---|
| `mdmo-chrome-v1.0.3.zip` | Chrome 扩展（MV3），供「加载已解压的扩展程序」或商店上传 |
| `mdmo-vscode-v1.0.3.vsix` | VSCode 插件安装包 |

## ✦ 致谢

应用图标字形基于 [Font Awesome Free](https://fontawesome.com) 的 markdown 图标改色（CC BY 4.0）。
