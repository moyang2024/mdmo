---
name: "quoted name"
single: 'single quoted'
count: 42
enabled: true
empty:
colon-in-value: key: value inside
# 全行注释应被跳过,不出现在表里
with-hash: value # 值内 # 不是注释,原样保留
---

# 引号、注释与字面量

- 成对外层引号应剥离:`quoted name` / `single quoted`(剥引号后含空格 → 纯文本)。
- 数字与布尔按字符串原样:`42` / `true`(单 token → code 芯片)。
- `empty` 无值 → 空 code 芯片。
- `colon-in-value` 首个冒号切键,其余冒号留在值里。
- `with-hash` 的值原样含 ` # 值内 # 不是注释,原样保留`?不——整段 `value # 值内…` 都是值。
