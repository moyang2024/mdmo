---
name: code-reviewer
description: Use when reviewing code changes - expert review with security and correctness focus
tools: [Read, Grep, Glob, Bash]
model: sonnet
---

# code-reviewer

agent 定义样例:对齐 Claude Code 子代理 frontmatter 形态。

- `tools` 应渲染为 4 枚芯片(Read / Grep / Glob / Bash)。
- `model` 单 token,应走行内 code 芯片。
