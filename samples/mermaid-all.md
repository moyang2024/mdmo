# mdmo mermaid 全图型验收样例

基于集成版本 mermaid **11.17.2** 的检测器注册表，覆盖全部可离线渲染的图型（31 种图族 / 38 个检测器条目）。
本文档是 mermaid 水合管线（占位 `<pre class="mermaid">` → `hydrateMermaid` → SVG → 灯箱）的专项验收基准。

## 管线约定（验收前必读）

- 围栏 info 必须恰为 `mermaid`（`highlight.ts` 的分流条件），图型由围栏内**首行关键字**决定（检测器按 `/^\s*关键字/` 匹配）。
- 水合配置：`securityLevel: 'strict'`、`theme: 'base'` + mdmo 亮/暗主题变量（见 `packages/core/src/mermaid.ts`）。
- `useMaxWidth` 仅对 flowchart/sequence 关闭（自然尺寸 + 容器横向滚动）；其余图型默认开启（缩放适配容器宽度）——两类宽度行为差异属预期。
- **失败行为**：单图语法错误时该占位被替换为「Syntax error in text」SVG，不阻塞后续图型；但 `hydrateMermaid` 最终会 reject（[content.ts](../packages/chrome/src/content.ts) 仅 console.warn），**整页图表灯箱按钮都不会挂载**。验收时若发现任何图表无灯箱按钮，先查 console 是否有 `[mdmo] mermaid 水合失败`。

## 流程与结构

### 流程图（flowchart-v2）

子图、多形状节点、虚线/无箭头连线与节点样式。注意 `style` 覆写**只动描边颜色不动宽度/填充**：写死填充会在暗色主题下浅底浅字不可读；写死 stroke-width 会以内联 `!important` 落到节点上（mermaid 用户样式语义），hover 描边加重对它失效：

```mermaid
flowchart TD
    subgraph SG[管线]
        direction LR
        A1[读取] --> A2(解码)
    end
    SG --> B{{分流}} --> C[(存储)]
    C -.->|降级| D>兜底]
    E((缓存)) --- F[清空]
    style B stroke:#D97757
```

### 流程图（graph 关键字，v1 检测器）

```mermaid
graph LR
    开始 --> 处理 --> 结束
```

### 时序图

自动编号、参与者盒、激活条、Note、loop/alt 分支（`mirrorActors: false` 验收点）：

```mermaid
sequenceDiagram
    autonumber
    actor U as 用户
    participant H as 宿主
    participant C as core
    U->>+H: 打开 md 文件
    H->>+C: renderMarkdown(text)
    C-->>-H: { html, toc }
    H->>-U: 展示预览
    Note over H,C: hydrateMermaid 水合图表
    loop 每个占位
        H->>C: 渲染 SVG
    end
    alt 暗色主题
        H->>H: 使用暗色主题变量
    else 亮色主题
        H->>H: 使用亮色主题变量
    end
```

### 类图

成员可见性、关系（继承/组合/聚合）、节点标注：

```mermaid
classDiagram
    class Renderer {
        +render(src: string) HTML
        -validate() bool
    }
    class MermaidHydrator {
        +hydrate(root: Element)
    }
    Renderer <|-- MermaidHydrator : 继承
    Renderer *-- Sanitizer : 组合
    Renderer o-- Plugin : 聚合
    note for Renderer "markdown-it 管线入口"
```

### 状态图（v2）

复合状态与转移标注：

```mermaid
stateDiagram-v2
    [*] --> 空闲
    空闲 --> 加载中: 打开 .md
    state 加载中 {
        [*] --> 解码
        解码 --> 渲染: UTF-8/GBK
    }
    加载中 --> 空闲: 完成/失败
    空闲 --> 批注: 启动画笔
    批注 --> 空闲: 保存
```

### ER 图

基数关系与属性列表：

```mermaid
erDiagram
    FILE ||--o{ BLOCK : "包含"
    FILE }o--|| THEME : "使用"
    FILE {
        string path PK
        string encoding
    }
    BLOCK {
        int index
        string type
    }
```

## 时间与旅程

### 甘特图

```mermaid
gantt
    title 发版周期
    dateFormat YYYY-MM-DD
    axisFormat %m-%d
    section 准备
    材料整理 :done, a1, 2026-12-20, 3d
    网页提交 :active, a2, after a1, 2d
    section 上架
    商店审核 :a3, after a2, 7d
```

### 时间线

```mermaid
timeline
    title mdmo 里程碑
    2026-12-26 : v1 合并 : Chrome 扩展
    2026-12-27 : VSCode 插件 : 全量测试
    2026-12-28 : 发版机制打通 : 1.0.3 上架
```

### 用户旅程

```mermaid
journey
    title 预览一天
    section 早晨
      打开文档: 5: 用户
      浏览图表: 4: 用户
    section 下午
      批注重点: 3: 用户, 审阅者
```

## 数据图表

### 饼图

```mermaid
pie showData
    title 图型覆盖
    "稳定图型" : 22
    "实验图型" : 9
```

### 象限图

```mermaid
quadrantChart
    title 图型优先级
    x-axis 低实现成本 --> 高实现成本
    y-axis 低价值 --> 高价值
    quadrant-1 尽快支持
    quadrant-2 排期支持
    quadrant-3 观望
    quadrant-4 按需
    "流程图": [0.3, 0.9]
    "雷达图": [0.6, 0.4]
```

### XY 图表（xychart-beta）

```mermaid
xychart-beta
    title "构建体积（KB）"
    x-axis [core, chrome, vscode]
    y-axis "KB" 0 --> 800
    bar [420, 180, 260]
    line [400, 170, 240]
```

### 桑基图（sankey-beta）

CSV 词法仅接受 ASCII 节点名（中文标签会破坏解析，引号也不被识别），故此处用英文标签：

```mermaid
sankey-beta
markdown-it,HTML,100
HTML,DOMPurify,100
DOMPurify,viewer,95
DOMPurify,error-fallback,5
```

### 雷达图（radar-beta）

```mermaid
radar-beta
    title 仓库健康度
    axis t["测试"], d["文档"], c["CI"], r["发版"]
    curve mdmo["mdmo"]{90, 75, 85, 80}
    max 100
```

## 架构与布局

### 架构图（architecture-beta）

图标参数会触发 iconify CDN 请求，离线验收刻意省略图标：

```mermaid
architecture-beta
    group app[浏览器]
    service ext[扩展] in app
    service sw[service worker] in app
    service fs[文件系统]
    ext:T -- B:sw
    sw:L -- R:fs
```

### 块图（block-beta）

```mermaid
block-beta
    columns 3
    输入["md 文件"]:3
    解码["编码探测"] 渲染["渲染"] 水合["水合"]
    输出["预览"]:3
    输入 --> 解码
    解码 --> 渲染
    渲染 --> 水合
    水合 --> 输出
```

### 数据包图（packet-beta）

```mermaid
packet-beta
    0-15: "源端口"
    16-31: "目标端口"
    32-63: "序列号"
    64-95: "确认号"
```

### C4 上下文图

```mermaid
C4Context
    title mdmo 系统上下文
    Person(user, "用户", "打开本地 md 文件")
    System(mdmo, "mdmo 预览", "渲染 Markdown 与图表")
    System_Ext(cws, "Chrome Web Store", "扩展分发")
    Rel(user, mdmo, "使用")
    Rel(mdmo, cws, "安装来源")
```

### 看板（kanban）

```mermaid
kanban
  TODO["待办"]
    docs["写全图型样例"]
    fix["修渲染边角"]
  WIP["进行中"]
    editor["所见即所得编辑"]
  DONE["已完成"]
    release["1.0.3 发版"]
```

### 信息图（info，已废弃但仍注册）

废弃后的语法仅剩 `title` 一行（`author`/`version` 字段已从语法移除）：

```mermaid
info
title mdmo 全图型样例
```

## 专项图

### Git 图（gitGraph）

```mermaid
gitGraph
    commit id: "init"
    commit id: "v1"
    branch annotate
    commit id: "画笔原型"
    checkout main
    commit id: "1.0.2"
    merge annotate
    commit id: "1.0.3" tag: "v1.0.3"
```

### 需求图（requirementDiagram）

```mermaid
requirementDiagram
    requirement base_req {
        id: 1
        text: "预览须离线可用"
        risk: low
        verifymethod: inspection
    }
    functionalRequirement render_req {
        id: 1.1
        text: "mermaid 图须水合为 SVG"
        risk: medium
        verifymethod: test
    }
    element core {
        type: package
        docRef: packages/core
    }
    core - satisfies-> render_req
    base_req - contains-> render_req
```

### 思维导图（mindmap）

```mermaid
mindmap
  root((mdmo))
    渲染
      markdown-it
      highlight.js
    图表
      mermaid
      KaTeX
    宿主
      Chrome 扩展
      VSCode
```

## 实验图型（v11.12~v11.17 新增）

11.17.2 检测器对这些图型只认 `-beta` 关键字（裸关键字是 v13+ 才有的别名），本节全部使用 `-beta` 形式。实验图型渲染失败属高概率事件——失败时会替换为错误 SVG 并使整页灯箱失效，正好验收「管线约定」里的降级行为。

### 泳道图（swimlane-beta，v11.16+）

```mermaid
swimlane-beta LR
    subgraph customer[用户]
        request[发起请求]
        confirm[确认更新]
    end
    subgraph support[支持]
        triage[分诊]
        answer[答复]
    end
    subgraph engineering[工程]
        fix[修复]
    end
    request --> triage
    triage -->|需改码| fix
    fix --> answer
    answer --> confirm
```

### 鱼骨图（ishikawa-beta，v11.12+）

首行为问题本身，其余按缩进组织成因层级：

```mermaid
ishikawa-beta
    渲染缺陷
    管线
        占位未替换
        消毒误伤
    主题
        变量缺失
        明暗不一致
    宿主
        重渲染竞态
```

### 维恩图（venn-beta，v11.12+）

集合与交集，`标识符["显示名"]:尺寸`：

```mermaid
venn-beta
    title 前端与后端
    set fe["前端"]:20
    set be["后端"]:16
    union fe,be["共享层"]:4
```

### 树视图（treeView-beta，v11.14+）

目录树缩进结构，`:::highlight` 高亮与 `##` 说明：

```mermaid
treeView-beta
    mdmo/
        packages/
            core/
            chrome/
            vscode/
        samples/
            mermaid-all.md :::highlight
        README.md ## 仓库说明
```

### 事件建模（eventmodeling，v11.15+）

唯一性编号的时间帧（`tf`）与实体类型（`ui`/`cmd`/`evt`）：

```mermaid
eventmodeling

tf 01 ui CartUI
tf 02 cmd AddItem { description: string }
tf 03 evt ItemAdded { description: string }
```

### Wardley 图（wardley-beta，v11.14+）

坐标为 `[可见度, 演进度]`（OWM 顺序，先 Y 后 X）：

```mermaid
wardley-beta
    title 预览价值链
    anchor users [0.90, 0.95]
    component preview [0.80, 0.85]
    component renderPipe [0.60, 0.70]
    component mermaid [0.40, 0.50]
    users -> preview
    preview -> renderPipe
    renderPipe -> mermaid
    evolve mermaid 0.75
    note "全图型支持" [0.30, 0.60]
```

### Cynefin 决策框架（cynefin-beta，v11.16+）

四象限 + 中心困惑区 + 跨域转移箭头：

```mermaid
cynefin-beta
    title 渲染缺陷分诊
    complex
        "图表随机失败"
    complicated
        "宽度计算偏差"
    clear
        "升级依赖版本"
    chaotic
        "整页白屏"
    confusion
        "偶现报错"
    complex --> complicated : "模式已识别"
    clear --> chaotic : "过度自信"
```

> 已知观感问题：暗色主题下四象限的条目徽章仍用 mermaid 内置的浅色底 + 白字，对比度不足；如需修复可在 `THEME_VARIABLES.dark` 增加 `cynefin` 专属变量（`themeVariables.cynefin.*`）。

### 树图（treemap，v11.17+）

嵌套矩形按数值分面积，节点为带引号名称 + 缩进层级：

```mermaid
treemap
"构建体积"
    "core"
        "markdown-it": 40
        "mermaid": 120
        "katex": 60
    "chrome": 30
    "vscode": 25
```

### 铁路图家族（railroad-*-beta，v11.16+，4 种语法变体）

EBNF（W3C/ISO 风格，规则以 `;` 结尾）：

```mermaid
railroad-ebnf-beta
    title "代码围栏"
    document = fence* ;
    fence = "```" info newline code "```" ;
    info = letter+ ;
    letter = "a" | "b" | "c" ;
```

ABNF（RFC 5234，`/` 表示或，`1*` 表示重复）：

```mermaid
railroad-abnf-beta
    title "Email 地址"
    address = local-part "@" domain ;
    local-part = 1*( ALPHA / DIGIT / "." / "-" ) ;
    domain = label *( "." label ) ;
    label = 1*( ALPHA / DIGIT / "-" ) ;
```

PEG（`<-` 定义，`/` 为有序选择）：

```mermaid
railroad-peg-beta
    title "四则运算"
    Expression <- Term (("+" / "-") Term)* ;
    Term <- Factor (("*" / "/") Factor)* ;
    Factor <- Number / "(" Expression ")" ;
    Number <- Digit+ ;
    Digit <- "0" / "1" / "2" / "3" / "4" / "5" / "6" / "7" / "8" / "9" ;
```

IR 原语（显式构造器）：

```mermaid
railroad-beta
    title "表达式 IR"
    expr = sequence(nonterminal("term"), zeroOrMore(sequence(choice(terminal("+"), terminal("-")), nonterminal("term")))) ;
    term = choice(nonterminal("number"), sequence(terminal("("), nonterminal("expr"), terminal(")"))) ;
    number = oneOrMore(nonterminal("digit")) ;
    digit = choice(terminal("0"), terminal("1"), terminal("2")) ;
```

## 结语

以上覆盖 mermaid 11.17.2 全部 31 种注册图族（38 个检测器条目）：

- 流程与结构 6 种：flowchart（`graph`/`flowchart`/elk 三检测器）、sequence、class（v1/v2）、state（v1/v2）、er、mindmap
- 时间与旅程 3 种：gantt、timeline、journey
- 数据图表 6 种：pie、quadrant、xychart、sankey、radar、treemap
- 架构与布局 7 种：architecture、block、packet、c4、kanban、swimlane、info（已废弃但仍注册）
- 专项 5 种：gitGraph、requirement、eventmodeling、ishikawa、treeView
- 决策与策略 2 种：cynefin、wardley
- 集合 1 种：venn
- 铁路图家族 1 族 4 变体：railroad（IR）、railroad-ebnf、railroad-abnf、railroad-peg

验收清单：每个围栏应水合为 SVG 且挂灯箱按钮；明暗两套主题变量均生效；console 无 `[mdmo] mermaid 水合失败`。

## 已知不支持（验收排除项）

- **zenuml**：mermaid 11.17.2 未内置注册（官方也需外部 CDN 注册），离线不可用——本文档刻意不含该图型；若写入会导致渲染错误 SVG 并使整页灯箱失效（见「管线约定」）。
- 其余全部注册图型都应在上文出现且渲染成功；若发现缺失或报错，即为本样例需要跟进的缺陷。
