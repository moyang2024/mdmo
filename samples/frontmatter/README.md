# frontmatter 元数据表 · 测试数据

用扩展打开本目录任意 `.md` 文件即可目检方案 B(元数据表)渲染。
`README.md` 自身无 frontmatter,链接可点击跳转。

## 正常组(应渲染为 mdmo-fm 表)

| 文件 | 覆盖点 | 预期 |
|---|---|---|
| [fm-skill.md](./fm-skill.md) | superpowers 式 skill:name/description/metadata 一层嵌套拍平/数组 | 6 行;`metadata.*` 拍平;`allowed-tools` 2 枚芯片 |
| [fm-agent.md](./fm-agent.md) | agent 定义:name/description/tools/model | 4 行;`tools` 4 枚芯片;`model` 单 token code 芯片 |
| [fm-quotes-comments.md](./fm-quotes-comments.md) | 引号剥离/全行注释/数字布尔/空值/值内冒号/值内 `#` | 7 行;含空格散文纯文本;空值为空 code 芯片 |
| [fm-chinese.md](./fm-chinese.md) | 中文键值/中文数组项/中文嵌套键 | 5 行;`tags` 3 枚芯片;键列显示中文 |
| [fm-edge.md](./fm-edge.md) | 空数组 `[]` / 无值键 | 2 行;空芯片组容器;空值空 code 芯片 |
| [fm-xss.md](./fm-xss.md) | 元数据注入 `<script>`/事件属性 | 全部转义为纯文本,不执行不出现真实标签 |

## 回退组(病态 YAML,应回退现状渲染:hr + 原文,不抛错)

| 文件 | 病态点 |
|---|---|
| [fm-bad-unclosed.md](./fm-bad-unclosed.md) | 行内数组未闭合 `[Read, Grep` |
| [fm-bad-mixed.md](./fm-bad-mixed.md) | 同一子块混用子键与短横线项 |
| [fm-bad-deep.md](./fm-bad-deep.md) | 嵌套超过一层 |
| [fm-bad-dash-flush.md](./fm-bad-dash-flush.md) | 短横线项未缩进 |

## 边界组(frontmatter 检测本身)

| 文件 | 覆盖点 | 预期 |
|---|---|---|
| [fm-empty.md](./fm-empty.md) | frontmatter 仅含注释(空 data) | 不渲染表,正文照常 |
| [fm-no-fm.md](./fm-no-fm.md) | 文档不以 `---` 开头,中部 hr | 无表,hr 原样渲染 |
