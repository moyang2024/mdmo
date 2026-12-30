# 墨阳 · Markdown v1.1.0

新增 **ECharts 数据图表通道**：```` ```echarts ```` 围栏直写官网示例，交互式渲染，明暗主题跟随——mermaid 管关系图，ECharts 管数据图，两个宿主行为完全一致。

## ✦ 本次新增

- **ECharts 数据图表**：`​```echarts` 围栏，三档图源全吃——官网旧版全脚本（`echarts.init(dom)` + `setOption`）、`const option = {...}` 对象字面量（可含箭头函数 formatter）、纯 JSON。官网示例粘贴即用
- **全图型覆盖**：柱/折线/散点/饼/玫瑰/雷达/热力/矩形树图/旭日/盒须/K线/关系/仪表/漏斗/平行坐标/桑基/主题河流/日历/custom/dataset/极坐标/象形柱/标注族/嵌套饼/分段视觉映射/dataZoom/timeline 组件轮播
- **内建交互完整保留**：tooltip、dataZoom、动画——这是相对静态图表的核心价值；图表全屏灯箱重新水合，交互同样保留
- **明暗主题跟随**：暖米底/炭黑字/赤陶橙 + 色盲验证 12 槽分类色板（与 mermaid 共享色板纪律）
- **失败可见且隔离**：单图求值失败落独立错误面板（错误消息 + 可折叠源码），不阻塞同页其余图表与灯箱

## ✦ 安全模型

`​```echarts` 围栏代码在扩展打包的**沙箱页**中执行：不透明源 iframe（`sandbox="allow-scripts"`）、无扩展 API、无宿主页访问、CSP 零网络。但仍是执行文档内代码——**打开他人分享的 Markdown 时请知悉**（README 有显著声明）。

## ✦ 修复

- mermaid 整体水合失败不再吞掉全页图表灯箱按钮（单图失败只影响自身）

## ✦ 下载

- VSCode：本 Release 附件 `mdmo-vscode-v1.1.0.vsix`，或 Marketplace 搜索「墨阳 Markdown」（自动更新）
- Chrome：本 Release 附件 zip，开发者模式加载已解压目录（Chrome Web Store 版本随后跟进）

## ✦ 说明

- ECharts 依赖为本地捆绑（~1MB，文档含 `​```echarts` 围栏时才加载），保持 100% 离线、无任何远程请求
- mermaid 行为零变化；两宿主共享同一渲染内核
