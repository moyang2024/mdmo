# mdmo echarts 验收样例

本文档是 echarts 水合管线（` ```echarts ` 围栏 → 占位 `<pre class="echarts" data-height>` → `hydrateEcharts` → 沙箱 iframe → 灯箱）的专项验收基准，每个围栏都是**能真实渲染的合法配置**（无占位伪数据）。对比样例：[mermaid-all.md](mermaid-all.md)（mermaid 全图型）、[full.md](full.md)（全功能样例）。

## 三档图源合同（验收前必读）

围栏 info 首词为 `echarts` 即分流，支持 `height=N` meta（缺省 360，clamp [80, 4000]，见 `packages/core/src/highlight.ts`）。图源按单遍执行的三档合同求值（见 `packages/core/src/echarts-sandbox-main.ts` 的 `evaluateChartSource`）：

- **档① 全脚本式**：围栏内自管 `echarts.init(dom)` + `myChart.setOption({...})`（官网旧版示例的写法），执行期间触发 init 即命中。`document.getElementById` 查无此 id 时由沙箱 shim 落到本图容器。
- **档② 对象字面量**：以 `const option = {...}` 收尾的 JS 图源（可用箭头函数 formatter 等任意 JS），脚本返回值命中 option 对象后由沙箱代其 init + set。
- **档③ 纯 JSON**：严格 JSON 文本（无函数、无注释）——语句位解析非法，自动回落到 `return (源码)` 表达式位求值。
- **失败隔离**：任一图求值 throw 或渲染报错，只落该图自己的错误面板（含可折叠源码），不阻塞同页其余图——见「失败样本」与其后的正常图。

各图数据均为确定性数据（无随机），便于逐次渲染比对。

## 档③ · 柱状图（严格 JSON）

纯 JSON 图源：双引号键、无函数、无注释——fence 内容可整体通过 `JSON.parse`，走档③ 表达式位求值路径：

```echarts
{
  "title": { "text": "周活跃用户" },
  "tooltip": { "trigger": "axis" },
  "xAxis": { "type": "category", "data": ["周一", "周二", "周三", "周四", "周五", "周六", "周日"] },
  "yAxis": { "type": "value" },
  "series": [
    { "name": "活跃用户", "type": "bar", "data": [820, 932, 901, 934, 1290, 1330, 1320] }
  ]
}
```

## 档② · 折线图（对象字面量 + 箭头函数 formatter）

JS 对象字面量图源，以 `const option = ...` 收尾——箭头函数 tooltip formatter 是 JSON 档表达不出的能力：

```echarts
// 档②：JS 对象字面量 + 箭头函数 formatter
const weeks = ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8']
const cold = [420, 432, 401, 454, 490, 530, 512, 478]
const warm = [380, 392, 391, 412, 456, 475, 461, 447]
const option = {
  title: { text: '构建耗时趋势（ms）' },
  tooltip: {
    trigger: 'axis',
    formatter: (params) =>
      params.map((p) => `${p.marker}${p.seriesName}（${p.name}）：${p.value} ms`).join('<br/>')
  },
  legend: { data: ['冷启动', '增量构建'] },
  xAxis: { type: 'category', boundaryGap: false, data: weeks },
  yAxis: { type: 'value' },
  series: [
    { name: '冷启动', type: 'line', smooth: true, data: cold, areaStyle: { opacity: 0.12 } },
    { name: '增量构建', type: 'line', smooth: true, data: warm, areaStyle: { opacity: 0.12 } }
  ]
}
```

## 档① · 官网旧版全脚本式（height=420）

`const dom = document.getElementById('main')` + `echarts.init(dom)` + `myChart.setOption({...})` 的官网旧版三段式，`height=420` 检验定高 meta 合同：

```echarts height=420
// 档①：官网旧版全脚本式——自取 DOM、自 init、自 setOption
const dom = document.getElementById('main')
const myChart = echarts.init(dom)
const option = {
  title: { text: '月度降水与平均气温' },
  tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
  legend: { data: ['降水量（mm）', '平均气温（℃）'] },
  xAxis: {
    type: 'category',
    data: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']
  },
  yAxis: [
    { type: 'value', name: '降水量', position: 'left' },
    { type: 'value', name: '气温', position: 'right' }
  ],
  series: [
    {
      name: '降水量（mm）',
      type: 'bar',
      data: [26, 42, 65, 88, 112, 168, 212, 196, 108, 56, 38, 24]
    },
    {
      name: '平均气温（℃）',
      type: 'line',
      yAxisIndex: 1,
      smooth: true,
      data: [2.0, 3.5, 8.2, 14.5, 19.8, 24.4, 28.1, 27.6, 22.9, 16.4, 9.2, 3.6]
    }
  ]
}
myChart.setOption(option)
```

## 档② · 饼图（height=240）

小高度 meta：`height=240` 下 radius/legend 按定高适配（标签关闭、图例置底），tooltip 用字符串模板 formatter：

```echarts height=240
// 档②：饼图 + height=240 定高合同
const option = {
  tooltip: { trigger: 'item', formatter: '{b}：{c}（{d}%）' },
  legend: { bottom: 0, itemWidth: 12, itemHeight: 12, textStyle: { fontSize: 11 } },
  series: [
    {
      name: '代码评审来源',
      type: 'pie',
      radius: '42%',
      center: ['50%', '42%'],
      label: { show: false },
      data: [
        { value: 235, name: '本地自查' },
        { value: 180, name: '同事评审' },
        { value: 124, name: '机器人建议' },
        { value: 88, name: '历史 issue' }
      ],
      emphasis: {
        itemStyle: { shadowBlur: 10, shadowOffsetX: 0, shadowColor: 'rgba(0, 0, 0, 0.5)' }
      }
    }
  ]
}
```

## 失败样本（单图错误面板）

fence 内容即一条 `throw`——求值期运行时错误，如实落该图自己的错误面板（消息 + 可折叠源码）。**它后面紧跟一张正常图**，验收单图失败不阻塞同页其余图：

```echarts
throw new Error('演示错误面板')
```

失败隔离演示：上图报错只影响它自己，本图照常渲染（档③ 严格 JSON）：

```echarts
{
  "title": { "text": "失败隔离演示：上图报错，本图照常渲染" },
  "tooltip": { "trigger": "axis" },
  "xAxis": { "type": "category", "data": ["A", "B", "C", "D"] },
  "yAxis": { "type": "value" },
  "series": [{ "name": "样本", "type": "scatter", "data": [12, 28, 19, 33] }]
}
```

## 档② · 大数据量横向条形图（height=640，36 行）

视觉验收用：36 行类别横向条形，验收条形密度、轴标签可读性与长列表下的定高表现。数据由确定性公式生成（无随机），逐次渲染一致：

```echarts height=640
// 档②：大数据量横向条形图——36 行类别，确定性数据
const repos = [
  'freeCodeCamp', '996.icu', 'react', 'vue', 'vscode', 'flutter',
  'tensorflow', 'linux', 'bootstrap', 'react-native', 'd3', 'node',
  'angular', 'typescript', 'svelte', 'deno', 'electron', 'tailwindcss',
  'vite', 'webpack', 'babel', 'jest', 'vitest', 'eslint',
  'prettier', 'axios', 'express', 'nest', 'nuxt', 'astro',
  'solid', 'qwik', 'alpine', 'htmx', 'pnpm', 'rollup'
]
const stars = repos.map((_, i) => 96 - i * 2 - ((35 - i) % 5))
const option = {
  title: { text: '开源项目热度榜（千 Star，示意数据）' },
  tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
  grid: { left: 8, right: 40, top: 44, bottom: 8, containLabel: true },
  xAxis: { type: 'value', name: '千星' },
  yAxis: { type: 'category', inverse: true, data: repos, axisLabel: { fontSize: 10 } },
  series: [
    {
      name: 'Star（千）',
      type: 'bar',
      barMaxWidth: 10,
      data: stars,
      label: { show: true, position: 'right', fontSize: 9 }
    }
  ]
}
```
