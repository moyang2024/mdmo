# Chrome Web Store 审核说明（提交时填入 Notes for reviewers）

## 扩展功能概述

mdmo 是本地 Markdown 文件渲染器：用户在浏览器中打开本地磁盘上的 `.md` / `.markdown` 文件时，扩展将其从纯文本渲染为格式化页面。

## 「允许访问文件网址」（file access）权限说明

- **为什么需要**：用户主动在浏览器中打开本地 Markdown 文件时，内容脚本必须读取该页面的文件内容才能渲染。这是扩展的核心功能，无此权限扩展完全无法工作。
- **读取范围**：仅当用户在地址栏打开某个 `.md` / `.markdown` 文件时读取**该文件本身**；不扫描目录、不枚举文件、不读取其他任何文件。
- **读取方式**：content script 通过消息让 service worker `fetch` 当前页面的 file:// URL 获取字节，按编码探测解码后在页面内渲染。渲染结果只替换当前标签页的 DOM。

## `storage` 权限说明

仅存储用户在工具栏弹窗中选择的主题偏好（字符串 `"auto" | "light" | "dark"`）。不含任何个人数据。

## 首次使用流程（引导设计）

安装后若用户未开启文件访问权限，扩展会自动打开一个引导页，说明开启步骤（chrome://extensions → 详情 → 允许访问文件网址）。此引导不收集任何信息。

## 隐私政策

https://github.com/moyang2024/mdmo/blob/main/store/privacy-policy.md

## 单一用途声明

本地 Markdown 文件的阅读渲染。无其他功能。
