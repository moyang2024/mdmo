# mdmo 样例文档

这是一份覆盖渲染管线全部功能件的手写样例：排版、代码高亮、数学公式、图表、媒体与跳转。
两个宿主（Chrome 扩展 / VSCode WebView）都以本文档作为渲染一致性的验收基准。

## 排版

普通段落支持 **加粗**、*斜体*、`行内代码`、~~删除线~~ 与 [外部链接](https://example.com)。
换行后的同段文字会自然回流；下方是引用块：

> 引用块用于突出提示内容。
> 可以有多行，行内同样支持 `代码` 与 **格式**。

### 强调与删除线

| 排版元素 | 写法 | 效果 |
| -------- | ---- | ---- |
| 加粗 | `**文本**` | **文本** |
| 斜体 | `*文本*` | *文本* |
| 删除线 | `~~文本~~` | ~~文本~~ |

#### 示例

下面这句同时使用多种强调：

> ***重要***：删除线 ~~不要这样写代码~~ 与 `monospace` 混排时优先级保持稳定。

### 键盘与折叠

按 <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd> 打开命令面板；macOS 对应 <kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd>。

<details>
<summary>点击展开：渲染管线说明</summary>

markdown-it 14 输出 GFM，经 DOMPurify 消毒后返回；mermaid 与 KaTeX 在宿主内异步/同步呈现。
本折叠块本身就是「安全内嵌 HTML」的验收点。

</details>

#### 示例

折叠块上方与排版小节里各有一个「示例」标题，用于钉住同名标题的 slug 去重行为。

## 代码

代码块走 highlight.js（common 子集），mermaid 围栏分流为占位符。

### 脚本语言

```javascript
// JavaScript：数组去重
const unique = (arr) => [...new Set(arr)];
console.log(unique([1, 2, 2, 3])); // [1, 2, 3]
```

```typescript
// TypeScript：泛型约束
function pick<T, K extends keyof T>(obj: T, ...keys: K[]): Pick<T, K> {
  return keys.reduce((acc, key) => ({ ...acc, [key]: obj[key] }), {} as Pick<T, K>);
}
```

```python
# Python：快速排序
def quicksort(xs):
    if len(xs) <= 1:
        return xs
    pivot, *rest = xs
    return quicksort([x for x in rest if x < pivot]) + [pivot] \
        + quicksort([x for x in rest if x >= pivot])
```

### 标记与数据

```json
{
  "name": "mdmo",
  "features": ["gfm", "katex", "mermaid"],
  "version": 1
}
```

```html
<!-- HTML：语义结构 -->
<article class="note">
  <h1>标题</h1>
  <p>段落文本</p>
</article>
```

```css
/* CSS：主题变量 */
:root {
  --mdmo-accent: #D97757;
}

.note a {
  color: var(--mdmo-accent);
}
```

```yaml
# YAML：工作流配置
name: ci
on: [push]
jobs:
  test:
    steps:
      - run: pnpm test
```

### 系统与查询

```bash
# Bash：构建与测试
pnpm install
pnpm -r test && pnpm -r build
echo "done: $?"
```

```go
// Go：并发计数
func count(words []string) map[string]int {
    counts := make(map[string]int)
    for _, w := range words {
        counts[w]++
    }
    return counts
}
```

```rust
// Rust：所有权示例
fn main() {
    let s = String::from("mdmo");
    let len = s.len();
    println!("{s} has {len} bytes");
}
```

```sql
-- SQL：聚合查询
SELECT user_id, COUNT(*) AS total
FROM commits
WHERE created_at >= '2026-01-01'
GROUP BY user_id
ORDER BY total DESC
LIMIT 10;
```

```java
// Java：Stream 求和
int total = IntStream.of(1, 2, 3)
    .map(x -> x * 2)
    .sum();
```

## 数学公式

### 行内公式

质能方程 $E = mc^2$ 与欧拉公式 $e^{i\pi} + 1 = 0$ 都是行内公式。

### 块级公式

$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$

$$
\nabla \cdot \mathbf{E} = \frac{\rho}{\varepsilon_0}
$$

## 图表

mermaid 图在渲染管线里先输出占位符，由宿主调用 `hydrateMermaid` 异步替换为 SVG。

### 流程图

```mermaid
flowchart LR
    A[读取 .md 文件] --> B{编码探测}
    B -->|UTF-8| C[直接解码]
    B -->|GBK| D[GB18030 回退]
    C --> E[renderMarkdown]
    D --> E
    E --> F[渲染预览]
```

### 时序图

```mermaid
sequenceDiagram
    participant U as 用户
    participant H as 宿主
    participant C as core
    U->>H: 打开 md 文件
    H->>C: renderMarkdown(text)
    C-->>H: { html, toc }
    H->>C: hydrateMermaid(root)
    C-->>H: SVG 替换占位
    H->>U: 展示预览
```

## 媒体与跳转

### 本地图片

相对路径图片由 `env.resolveAssetPath` 钩子解析：

![本地图片](./sample-image.png)

### 文档间链接

相对 md 链接由 `env.resolveLink` 钩子解析并附 `data-mdmo-href`：

[跳转到 GBK 样例](./gbk-sample.md)

[跳转到压力测试样例](./stress.md)（超长行代码、百行代码块、复杂流程图、多参与者时序图、宽表格）

## 任务列表

- [x] markdown-it 管线搭建
- [x] KaTeX 数学公式
- [x] mermaid 占位与水合
- [ ] 所见即所得编辑（后续版本）
- [ ] 导出 PDF（后续版本）

## 结语

以上覆盖：12 种语言代码块、行内与块级公式、mermaid 流程图与时序图、GFM 表格、任务列表、本地图片、文档间链接、安全内嵌 HTML（details/kbd）、4 级标题嵌套与同名标题去重。
