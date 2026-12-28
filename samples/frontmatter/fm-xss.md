---
name: <b>bold-face</b>
description: <script>alert('xss')</script> should be escaped as plain text
onclick: "x" onmouseover="alert(1"
tags: [<img src=x onerror=alert(2)>, &amp; entity]
---

# 元数据注入消毒

- 所有尖括号、引号、`&` 都应显示为字面文本,不产生真实标签或事件属性。
- 页面里不应存在 `<script>` / `<img>` 元素;`name` 值显示为 `<b>bold-face</b>` 原文。
- 数组项 `[<img src=x onerror=alert(2)>]` → 芯片内是转义文本,不触发 onerror。
