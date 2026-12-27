// 目录（TOC）提取件：标题 slug 规则 + 层级树构建。
//
// slug 规则（Global Constraints）：trim + 小写 + 空白折叠为 `-`，剥离常见 ASCII 标点；
// 同名去重由 markdown-it-anchor 提供（uniqueSlugStartIndex: 1 → 第二个同名标题追加 `-1` 后缀）。

export interface TocItem {
  level: number
  text: string
  id: string
  children: TocItem[]
}

// 从渲染管线收集的标题行（渲染中由 anchor callback 填充，见 markdown.ts）
export interface HeadingRef {
  level: number
  text: string
  id: string
}

// ASCII 标点剥离集：保留 `-` 与 `_`（可读且不破坏 CSS 选择器/URL）；
// 中日韩等非 ASCII 字符不在此列，天然保留（`# 概述` → `概述`）。
const STRIP_RE = /[!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~]/g

export function slugify(src: string): string {
  return src
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(STRIP_RE, '')
}

// 栈式树构建：弹出 level >= 当前的栈顶，剩余最近栈顶即父级；栈空则挂根。
// 跳级（如 h1 直接到 h3）不合成中间层，直接作为子级。
export function buildToc(headings: readonly HeadingRef[]): TocItem[] {
  const root: TocItem[] = []
  const stack: TocItem[] = []
  for (const { level, text, id } of headings) {
    const item: TocItem = { level, text, id, children: [] }
    while (stack.length > 0 && stack[stack.length - 1].level >= level) stack.pop()
    const parent = stack[stack.length - 1]
    if (parent) parent.children.push(item)
    else root.push(item)
    stack.push(item)
  }
  return root
}
