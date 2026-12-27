# 压力测试样例：超长内容与紧凑空间

> 本文件用于检验空间不足时的可读性：超长行代码、百行级大代码块、复杂流程图、
> 多参与者时序图、宽表格。预期行为——代码与表格横向滚动，mermaid 保持自然尺寸横向滚动，
> 不整体缩放成看不清的一小条。

## 1. 超长行代码（横向滚动）

```js
const veryLongConfigurationString = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyLCJzY29wZSI6InJlYWQ6ZG9jdW1lbnRzIHdyaXRlOmRvY3VtZW50cyBhZG1pbjpyZXBvc2l0b3JpZXMifQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
const anotherVeryLongLine = `SELECT user_id, user_name, user_email, created_at, last_login_at, account_status, billing_plan, storage_quota, storage_used, team_id FROM user_accounts WHERE account_status = 'ACTIVE' AND last_login_at > DATE_SUB(NOW(), INTERVAL 90 DAY) AND billing_plan IN ('PRO', 'TEAM', 'ENTERPRISE') ORDER BY storage_used DESC LIMIT 200 OFFSET 400;`;
console.log(veryLongConfigurationString.slice(0, 64), anotherVeryLongLine.length);
```

## 2. 百行级大代码块

```ts
interface User {
  id: string
  name: string
  email: string
  createdAt: Date
  lastLoginAt: Date | null
  status: 'active' | 'suspended' | 'deleted'
  plan: 'free' | 'pro' | 'team' | 'enterprise'
  quotaBytes: number
  usedBytes: number
  teamId: string | null
}

interface Team {
  id: string
  name: string
  owner: string
  members: string[]
  sharedQuotaBytes: number
  billingCycle: 'monthly' | 'yearly'
}

interface AuditEntry {
  id: string
  actorId: string
  action: 'login' | 'logout' | 'upload' | 'download' | 'delete' | 'share' | 'quota_change'
  targetId: string | null
  at: Date
  metadata: Record<string, unknown>
}

const QUOTA_LIMITS: Record<User['plan'], number> = {
  free: 1_073_741_824,
  pro: 107_374_182_400,
  team: 1_099_511_627_776,
  enterprise: Number.MAX_SAFE_INTEGER,
}

function computeUsage(user: User, team: Team | null): { used: number; limit: number; ratio: number } {
  const limit = team ? team.sharedQuotaBytes : QUOTA_LIMITS[user.plan]
  const used = team ? team.members.reduce((sum, id) => sum + id.length * 1024, user.usedBytes) : user.usedBytes
  return { used, limit, ratio: limit === 0 ? 0 : used / limit }
}

function shouldThrottleUpload(ratio: number): boolean {
  if (ratio >= 1) return true
  if (ratio >= 0.95) return true
  if (ratio >= 0.9) return false
  return false
}

export class AccountService {
  private audit: AuditEntry[] = []

  constructor(
    private users: Map<string, User>,
    private teams: Map<string, Team>,
  ) {}

  login(userId: string): AuditEntry {
    const user = this.requireUser(userId)
    user.lastLoginAt = new Date()
    return this.record(user.id, 'login', null)
  }

  upload(userId: string, bytes: number): AuditEntry {
    const user = this.requireUser(userId)
    const team = user.teamId ? this.teams.get(user.teamId) ?? null : null
    const usage = computeUsage(user, team)
    user.usedBytes += bytes
    if (shouldThrottleUpload(usage.ratio)) {
      throw new Error(`quota exceeded: ${usage.used}/${usage.limit}`)
    }
    return this.record(userId, 'upload', null, { bytes })
  }

  share(userId: string, targetId: string): AuditEntry {
    this.requireUser(userId)
    return this.record(userId, 'share', targetId)
  }

  private requireUser(id: string): User {
    const user = this.users.get(id)
    if (!user) throw new Error(`user not found: ${id}`)
    return user
  }

  private record(actorId: string, action: AuditEntry['action'], targetId: string | null, metadata: Record<string, unknown> = {}): AuditEntry {
    const entry: AuditEntry = { id: crypto.randomUUID(), actorId, action, targetId, at: new Date(), metadata }
    this.audit.push(entry)
    return entry
  }
}
```

## 3. 复杂流程图（子图 + 长标签）

```mermaid
flowchart TD
    Start([用户打开预览]) --> Detect{检测文件类型}
    Detect -->|*.md / *.markdown| Takeover[接管渲染]
    Detect -->|其他类型| Ignore[忽略]

    subgraph 管线 Pipeline
        Takeover --> Fetch[经 service worker 读取原始字节]
        Fetch --> Decode[编码探测解码 BOM → UTF-8 → GB18030]
        Decode --> Parse[markdown-it 解析 + 位置映射]
        Parse --> Sanitize[DOMPurify 消毒]
        Sanitize --> Assets[两阶段资产解析]
    end

    Assets --> Mermaid{包含 mermaid 块?}
    Mermaid -->|是| Hydrate[异步水合图表]
    Mermaid -->|否| Direct[直接输出]
    Hydrate --> Layout

    subgraph 布局 Layout
        Layout0[TOC 构建] --> CodeEnhance[代码块增强 语言标签 + 复制]
        CodeEnhance --> Theme[主题应用 明/暗]
    end

    Direct --> Layout0[TOC 构建]
    Layout --> Done([完成渲染])

    Done -.->|文件修改| Detect
```

## 4. 多参与者时序图（长消息）

```mermaid
sequenceDiagram
    autonumber
    actor U as 用户
    participant E as 编辑器 Editor
    participant H as 扩展宿主 Host
    participant W as WebView 预览
    participant C as 渲染内核 Core
    participant F as 文件系统

    U->>E: 打开 sample.md（可能是 GBK 编码）
    E->>H: 创建/复用预览面板（按 URI 索引）
    H->>W: postMessage update {text, baseUrl, theme}
    W->>C: renderMarkdown(text, env)
    C->>C: 解析 → 消毒 → TOC → 占位符
    C-->>W: {html, toc}
    W->>W: 写入 DOM + 代码块增强 + TOC 悬浮面板
    W->>H: assets {refs: 绝对 file:// 路径数组}
    H->>H: asWebviewUri 逐位映射（失败位原样回传）
    H-->>W: assetsResolved {uris}
    W->>W: img.src 按下标回填
    W->>C: hydrateMermaid(root, theme)
    C->>C: 动态 import mermaid + 主题变量
    C-->>W: SVG 替换占位
    U->>E: 输入一个字符
    E->>H: onDidChangeTextDocument
    H->>H: 去抖 300ms 合并
    H->>W: update（最新全文）
    W->>C: 全量重渲染
    U->>E: Ctrl+S 保存
    E->>F: 写盘（UTF-8 或文档原编码）
    Note over U,F: 预览始终不写盘；编码解码只在读取侧
```

## 5. 宽表格（10 列）

| 包 | 入口 | 构建器 | 测试器 | 状态 | 依赖 core | 目标平台 | 产物 | 验证方式 | 后续 |
|---|---|---|---|---|---|---|---|---|---|
| core | src/index.ts | vite lib | vitest | ✅ 完成 | — | 双端共享 | dist + css | 快照 82 例 | 编辑口子 |
| chrome | src/content.ts | vite iife×2 | 构建+实机 | ✅ 完成 | 源码级 | file:// 页面 | dist 8 文件 | CDP 自动化 | .MD 已修 |
| chrome/popup | src/popup | vite app | 构建+实机 | ✅ 完成 | 内联样式 | popup | popup.html | 用户实测 | — |
| chrome/guide | src/guide | vite app | 构建+实机 | ✅ 完成 | 内联样式 | 引导页 | guide.html | 用户实测 | — |
| vscode host | src/extension.ts | esbuild | 桩模拟+F5 | ✅ 完成 | src/decode 深引 | 扩展宿主 | out/extension.js | 用户 F5 | 缓存失效 |
| vscode webview | webview/src | vite app | F5 实测 | ✅ 完成 | 源码级 | webview | media/webview | 用户 F5 | 外链桥接 |
| samples | make-fixtures | node 脚本 | 自校验 | ✅ 完成 | iconv-lite | 全平台 | md+png | 肉眼 | 压力样例 |
| SPIKE | packages/chrome/spike | 无构建 | 实测 | ✅ 结论 INLINE | 无 | Chrome 159 | 一次性 | CDP | 已归档 |
| 未来编辑 | 未创建 | 未定 | 未定 | 📋 规划中 | Milkdown | 双端 | — | — | v2 |
| 上架 | 未创建 | 未定 | 审核 | 📋 规划中 | 权限收敛 | 双端商店 | vsix/crx | 审核 | v2 |

## 6. 密集公式与行内代码混排

设渲染耗时 $T = T_{parse} + T_{sanitize} + T_{toc}$，当 $\lvert x \rvert \to \infty$ 时 $f(x) = O(\log n)$；代码见 `renderMarkdown()`，配置见 `createMd()`， $\sum_{i=1}^{n} i = \frac{n(n+1)}{2}$。
