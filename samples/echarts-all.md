# ECharts 全图族验收样例

对齐 `samples/mermaid-all.md` 的定位：一次覆盖 ECharts core 2D 主要图族，供双宿主明暗主题人工核对与自动化验收。共 **28** 个围栏：折线/柱状/散点/饼/玫瑰/雷达/热力/树图/矩形树图/旭日/盒须/K线/关系/仪表/漏斗/平行坐标/桑基/主题河流/日历/custom/dataset/极坐标/象形柱/标注/嵌套饼/分段视觉映射/dataZoom/timeline 组件轮播，三档图源合同均有落样（档①见第 23 节，合同专项细样另见 `samples/echarts.md`）。**不在覆盖范围**：geo / map（需注册地图资产，离线包不含）；lines 系列（echarts 6.1.0 直角坐标系坐标映射损坏、geo 坐标系需地图，均为上游缺陷）。

所有数据为确定性公式生成，无随机数；tooltip / formatter 类函数按档②书写。

## 1. 折线面积图（档③ · 纯 JSON）

```echarts
{ "xAxis": { "type": "category", "boundaryGap": false, "data": ["1月","2月","3月","4月","5月","6月","7月","8月","9月","10月","11月","12月"] }, "yAxis": { "type": "value" }, "grid": { "left": 48, "right": 24, "top": 32, "bottom": 36 }, "tooltip": { "trigger": "axis" }, "series": [{ "name": "访客", "type": "line", "smooth": true, "areaStyle": { "opacity": 0.18 }, "data": [820, 932, 901, 934, 1290, 1330, 1320, 1401, 1290, 1103, 1210, 1006] }] }
```

## 2. 双序列折线 + 箭头函数 tooltip（档② · 函数能力）

```echarts
const months = ["周一","周二","周三","周四","周五","周六","周日"]
const option = {
  xAxis: { type: "category", data: months },
  yAxis: { type: "value" },
  legend: { top: 4 },
  tooltip: {
    trigger: "axis",
    formatter: ps => ps.map(p => `${p.marker}${p.seriesName}：${p.value}`).join("<br/>")
  },
  series: [
    { name: "最高", type: "line", data: [11, 11, 15, 13, 12, 13, 10], smooth: true },
    { name: "最低", type: "line", data: [1, -2, 2, 5, 3, 2, 0], smooth: true }
  ]
}
```

## 3. 堆叠柱状图（档③ · 纯 JSON）

```echarts
{ "xAxis": { "type": "category", "data": ["周一","周二","周三","周四","周五","周六","周日"] }, "yAxis": { "type": "value" }, "legend": { "top": 4 }, "tooltip": { "trigger": "axis" }, "series": [ { "name": "直接访问", "type": "bar", "stack": "总量", "data": [320, 302, 341, 374, 390, 450, 420] }, { "name": "邮件营销", "type": "bar", "stack": "总量", "data": [120, 132, 101, 134, 90, 230, 210] }, { "name": "联盟广告", "type": "bar", "stack": "总量", "data": [220, 182, 191, 234, 290, 330, 310] } ] }
```

## 4. 散点 2000 点 + 函数 symbolSize（档② · 循环生成）

```echarts
const data = []
for (let i = 0; i < 2000; i++) {
  const t = i * 0.05
  data.push([Number((Math.sin(t) * 40 + Math.cos(t * 2.7) * 15).toFixed(2)), Number((Math.cos(t * 1.3) * 30 + Math.sin(t * 0.7) * 20).toFixed(2))])
}
const option = {
  xAxis: { type: "value", splitLine: { show: true } },
  yAxis: { type: "value" },
  series: [{
    type: "scatter",
    data,
    symbolSize: (val) => 3 + Math.abs(val[0]) * 0.12,
    itemStyle: { opacity: 0.55 }
  }]
}
```

## 5. 玫瑰饼图（档③ · 纯 JSON）

```echarts
{ "tooltip": { "trigger": "item" }, "legend": { "bottom": 4 }, "series": [{ "name": "访问来源", "type": "pie", "roseType": "area", "radius": ["18%", "72%"], "itemStyle": { "borderRadius": 4, "borderColor": "transparent", "borderWidth": 1 }, "label": { "show": false }, "data": [ { "value": 40, "name": "直接访问" }, { "value": 38, "name": "邮件营销" }, { "value": 32, "name": "联盟广告" }, { "value": 30, "name": "视频投放" }, { "value": 28, "name": "搜索引擎" } ] }] }
```

## 6. 雷达图（档③ · 纯 JSON）

```echarts
{ "legend": { "top": 4 }, "radar": { "indicator": [ { "name": "销售", "max": 100 }, { "name": "管理", "max": 100 }, { "name": "技术", "max": 100 }, { "name": "客服", "max": 100 }, { "name": "研发", "max": 100 }, { "name": "市场", "max": 100 } ], "radius": "62%" }, "series": [{ "type": "radar", "data": [ { "value": [85, 62, 90, 74, 88, 66], "name": "2025" }, { "value": [70, 55, 73, 60, 64, 58], "name": "2024" } ] }] }
```

## 7. 热力图 + 连续型 visualMap（档② · 循环生成，height=420）

```echarts height=420
const hours = ["0时","2时","4时","6时","8时","10时","12时","14时","16时","18时","20时","22时"]
const days = ["周一","周二","周三","周四","周五","周六","周日"]
const data = []
for (let d = 0; d < 7; d++) {
  for (let h = 0; h < 12; h++) {
    const v = Math.round(30 + 50 * Math.exp(-((h - 6) ** 2) / 18) + (d >= 5 ? 18 : 0))
    data.push([h, d, v])
  }
}
const option = {
  tooltip: { formatter: p => `${days[p.value[1]]} ${hours[p.value[0]]}：${p.value[2]}` },
  grid: { left: 64, right: 90, top: 16, bottom: 48 },
  xAxis: { type: "category", data: hours, splitArea: { show: true } },
  yAxis: { type: "category", data: days, splitArea: { show: true } },
  visualMap: { min: 20, max: 110, calculable: true, orient: "vertical", right: 8, top: "center" },
  series: [{ type: "heatmap", data }]
}
```

## 8. 矩形树图（档③ · 纯 JSON，height=400）

```echarts
{ "series": [{ "type": "treemap", "roam": false, "nodeClick": false, "breadcrumb": { "show": false }, "label": { "show": true }, "levels": [{ "depth": 1 }, { "depth": 2 }], "data": [ { "name": "前端", "children": [ { "name": "框架", "value": 42, "children": [ { "name": "Vue", "value": 18 }, { "name": "React", "value": 16 }, { "name": "Svelte", "value": 8 } ] }, { "name": "构建", "value": 24, "children": [ { "name": "Vite", "value": 14 }, { "name": "esbuild", "value": 10 } ] } ] }, { "name": "后端", "children": [ { "name": "运行时", "value": 30, "children": [ { "name": "Node", "value": 20 }, { "name": "Deno", "value": 10 } ] }, { "name": "数据库", "value": 22, "children": [ { "name": "SQLite", "value": 12 }, { "name": "PG", "value": 10 } ] } ] }, { "name": "工具", "children": [ { "name": "编辑器", "value": 16 }, { "name": "CLI", "value": 12 } ] } ] }] }
```

## 9. 旭日图（档③ · 纯 JSON，height=400）

```echarts
{ "series": [{ "type": "sunburst", "radius": ["12%", "88%"], "label": { "rotate": "radial" }, "data": [ { "name": "工作", "children": [ { "name": "编码", "value": 42, "children": [ { "name": "core", "value": 24 }, { "name": "chrome", "value": 10 }, { "name": "vscode", "value": 8 } ] }, { "name": "评审", "value": 16 }, { "name": "设计", "value": 12 } ] }, { "name": "生活", "children": [ { "name": "阅读", "value": 18 }, { "name": "运动", "value": 14 }, { "name": "烹饪", "value": 10 } ] }, { "name": "休整", "value": 22 } ] }] }
```

## 10. 盒须图（档② · 循环自算五数概括）

```echarts
const boxes = []
for (let g = 0; g < 5; g++) {
  const vals = []
  for (let i = 0; i < 40; i++) {
    const t = i * 0.32 + g * 1.7
    vals.push(50 + g * 8 + Math.sin(t) * 18 + Math.cos(t * 2.3) * 7)
  }
  vals.sort((a, b) => a - b)
  const q = (p) => { const i = (vals.length - 1) * p; const lo = Math.floor(i); return vals[lo] + (vals[Math.min(lo + 1, vals.length - 1)] - vals[lo]) * (i - lo) }
  boxes.push([vals[0], q(0.25), q(0.5), q(0.75), vals[vals.length - 1]].map(v => Number(v.toFixed(1))))
}
const option = {
  xAxis: { type: "category", data: ["组A", "组B", "组C", "组D", "组E"] },
  yAxis: { type: "value", name: "耗时" },
  series: [{ name: "boxplot", type: "boxplot", data: boxes }]
}
```

## 11. K 线图（档② · 确定性随机游走，height=420）

```echarts height=420
const dates = []
const kdata = []
let close = 120
for (let i = 0; i < 60; i++) {
  dates.push(`D${i + 1}`)
  const open = close
  const drift = Math.sin(i * 0.4) * 3 + Math.cos(i * 0.17) * 2
  close = Number((open + drift).toFixed(2))
  const high = Number((Math.max(open, close) + Math.abs(drift) * 0.6 + 1).toFixed(2))
  const low = Number((Math.min(open, close) - Math.abs(drift) * 0.6 - 1).toFixed(2))
  kdata.push([open, close, low, high])
}
const option = {
  tooltip: { trigger: "axis" },
  grid: { left: 56, right: 20, top: 16, bottom: 36 },
  xAxis: { type: "category", data: dates, boundaryGap: true },
  yAxis: { type: "value", scale: true },
  series: [{ type: "candlestick", data: kdata, itemStyle: { color: "#D97757", color0: "#E3DFD3", borderColor: "#B85C3E", borderColor0: "#8A8171" } }]
}
```

## 12. 关系图（力导向）（档③ · 纯 JSON，height=420）

```echarts height=420
{ "tooltip": {}, "series": [{ "type": "graph", "layout": "force", "roam": false, "label": { "show": true }, "force": { "repulsion": 320, "edgeLength": 90 }, "categories": [ { "name": "内核" }, { "name": "宿主" }, { "name": "资产" } ], "nodes": [ { "name": "core", "category": 0, "value": 10, "symbolSize": 46 }, { "name": "echarts.ts", "category": 0, "value": 8, "symbolSize": 34 }, { "name": "sandbox-main", "category": 0, "value": 7, "symbolSize": 30 }, { "name": "chrome", "category": 1, "value": 6, "symbolSize": 28 }, { "name": "vscode", "category": 1, "value": 6, "symbolSize": 28 }, { "name": "sandbox.html", "category": 2, "value": 5, "symbolSize": 24 }, { "name": "echarts.min.js", "category": 2, "value": 5, "symbolSize": 24 } ], "links": [ { "source": "core", "target": "echarts.ts" }, { "source": "core", "target": "sandbox-main" }, { "source": "echarts.ts", "target": "chrome" }, { "source": "echarts.ts", "target": "vscode" }, { "source": "sandbox-main", "target": "sandbox.html" }, { "source": "sandbox.html", "target": "echarts.min.js" } ] }] }
```

## 13. 仪表盘（档② · formatter，height=300）

```echarts
const option = {
  series: [{
    type: "gauge",
    startAngle: 210,
    endAngle: -30,
    min: 0,
    max: 100,
    progress: { show: true, width: 14 },
    axisLine: { lineStyle: { width: 14 } },
    axisTick: { show: false },
    splitLine: { length: 8 },
    axisLabel: { distance: 18 },
    detail: {
      valueAnimation: true,
      formatter: v => `${v} 分`
    },
    data: [{ value: 86, name: "验收通过率" }],
    title: { offsetCenter: [0, "62%"] }
  }]
}
```

## 14. 漏斗图（档③ · 纯 JSON）

```echarts
{ "tooltip": { "trigger": "item" }, "series": [{ "name": "转化", "type": "funnel", "left": "12%", "width": "76%", "min": 0, "max": 100, "gap": 3, "label": { "show": true, "position": "inside" }, "data": [ { "value": 100, "name": "打开文档" }, { "value": 82, "name": "看到图表" }, { "value": 64, "name": "悬停 tooltip" }, { "value": 47, "name": "打开灯箱" }, { "value": 31, "name": "切换主题" } ] }] }
```

## 15. 平行坐标（档② · 三组画像分色，height=420）

```echarts height=420
const dims = ["预算", "人力", "周期", "风险", "收益"]
const mk = (n, base, spread, seed) => {
  const rows = []
  for (let i = 0; i < n; i++) {
    const t = i * 0.9 + seed
    rows.push([
      Number((base[0] + Math.sin(t) * spread[0]).toFixed(1)),
      Number((base[1] + Math.cos(t) * spread[1]).toFixed(1)),
      Number((base[2] + Math.sin(t + 1) * spread[2]).toFixed(1)),
      Number((base[3] + Math.cos(t + 2) * spread[3]).toFixed(1)),
      Number((base[4] + Math.sin(t + 3) * spread[4]).toFixed(1))
    ])
  }
  return rows
}
const option = {
  parallelAxis: [
    { dim: 0, name: dims[0], min: 0, max: 40 },
    { dim: 1, name: dims[1], min: 0, max: 20 },
    { dim: 2, name: dims[2], min: 1, max: 7 },
    { dim: 3, name: dims[3], min: 0, max: 12 },
    { dim: 4, name: dims[4], min: 0, max: 70 }
  ],
  parallel: { layout: "vertical" },
  legend: { top: 4 },
  series: [
    { name: "稳健型", type: "parallel", data: mk(6, [12, 5, 2, 2, 30], [3, 1.5, 0.5, 1, 5], 0), lineStyle: { width: 1.4, opacity: 0.5 } },
    { name: "均衡型", type: "parallel", data: mk(6, [22, 10, 3.5, 5, 45], [4, 2, 0.6, 1.2, 6], 2), lineStyle: { width: 1.4, opacity: 0.5 } },
    { name: "激进型", type: "parallel", data: mk(6, [32, 15, 5, 9, 60], [4, 2, 0.8, 1.5, 5], 4), lineStyle: { width: 1.4, opacity: 0.5 } }
  ]
}
```

## 16. 桑基图（档③ · 纯 JSON，中文节点，height=420）

```echarts height=420
{ "series": [{ "type": "sankey", "left": 32, "top": 24, "right": 96, "bottom": 24, "nodeWidth": 14, "nodeGap": 10, "emphasis": { "focus": "adjacency" }, "label": { "show": true }, "data": [ { "name": "Markdown" }, { "name": "代码块" }, { "name": "mermaid" }, { "name": "echarts" }, { "name": "公式" }, { "name": "静态 SVG" }, { "name": "沙箱交互图" } ], "links": [ { "source": "Markdown", "target": "代码块", "value": 60 }, { "source": "Markdown", "target": "公式", "value": 25 }, { "source": "代码块", "target": "mermaid", "value": 34 }, { "source": "代码块", "target": "echarts", "value": 26 }, { "source": "mermaid", "target": "静态 SVG", "value": 34 }, { "source": "echarts", "target": "沙箱交互图", "value": 26 } ] }] }
```

## 17. 主题河流（档② · 循环生成，height=420）

```echarts height=420
const kinds = ["渲染", "水合", "高亮", "公式"]
const data = []
const start = new Date("2025-11-01T00:00:00Z").getTime()
const day = 24 * 3600 * 1000
for (let i = 0; i < 60; i++) {
  const t = new Date(start + i * day).toISOString().slice(0, 10)
  for (let k = 0; k < 4; k++) {
    data.push([t, Math.round(30 + 25 * Math.sin(i * 0.3 + k) + k * 12), kinds[k]])
  }
}
const option = {
  tooltip: { trigger: "axis" },
  legend: { top: 4 },
  singleAxis: { type: "time", top: 40, bottom: 40, axisTick: {}, axisLabel: {} },
  series: [{ type: "themeRiver", data, emphasis: { focus: "series" }, label: { show: false } }]
}
```

## 18. 日历热力图（档② · 循环生成，height=420）

```echarts height=420
const data = []
const start = new Date("2025-01-01T00:00:00Z").getTime()
const day = 24 * 3600 * 1000
for (let i = 0; i < 240; i++) {
  const t = new Date(start + i * day).toISOString().slice(0, 10)
  data.push([t, Math.round(20 + 30 * Math.abs(Math.sin(i * 0.21)) + (i % 7 === 5 || i % 7 === 6 ? 25 : 0))])
}
const option = {
  visualMap: { min: 10, max: 80, orient: "horizontal", left: "center", top: 8 },
  calendar: { top: 64, left: 48, right: 16, cellSize: ["auto", 14], range: ["2025-01", "2025-08"], itemStyle: { borderWidth: 1 } },
  series: [{ type: "heatmap", coordinateSystem: "calendar", data }]
}
```

## 19. dataZoom 混合双序列（档② · 循环生成，height=420）

```echarts height=420
const cats = []
const bars = []
const lineData = []
for (let i = 0; i < 60; i++) {
  cats.push(`#${i + 1}`)
  bars.push(Math.round(50 + 45 * Math.abs(Math.sin(i * 0.22))))
  lineData.push(Number((Math.sin(i * 0.15) * 40 + 60).toFixed(1)))
}
const option = {
  tooltip: { trigger: "axis" },
  legend: { top: 4 },
  grid: { left: 56, right: 56, top: 44, bottom: 64 },
  xAxis: { type: "category", data: cats },
  yAxis: [
    { type: "value", name: "量" },
    { type: "value", name: "率", position: "right", max: 120 }
  ],
  dataZoom: [
    { type: "inside", start: 30, end: 70 },
    { type: "slider", bottom: 8, height: 18 }
  ],
  series: [
    { name: "量", type: "bar", data: bars },
    { name: "率", type: "line", yAxisIndex: 1, data: lineData, smooth: true }
  ]
}
```

## 20. custom 系列 renderItem（档② · 完整 JS 能力展示）

```echarts
const cats = ["A", "B", "C", "D", "E", "F"]
const vals = [34, 52, 28, 66, 41, 58]
const option = {
  tooltip: {},
  grid: { left: 48, right: 24, top: 24, bottom: 36 },
  xAxis: { type: "category", data: cats },
  yAxis: { type: "value", max: 80 },
  series: [{
    type: "custom",
    renderItem: (params, api) => {
      const x = api.coord([api.value(0), api.value(1)])
      const w = api.size([1, 0])[0] * 0.42
      return {
        type: "group",
        children: [
          { type: "rect", shape: { x: x[0] - w / 2, y: x[1], width: w, height: api.size([0, 1])[1] * api.value(1) * 0 + (api.coord([0, 0])[1] - x[1]) }, style: { fill: "#D97757" } },
          { type: "circle", shape: { cx: x[0], cy: x[1] - 9, r: 5 }, style: { fill: "#E88B6A" } }
        ]
      }
    },
    data: vals.map((v, i) => [i, v])
  }]
}
```

## 21. dataset + encode（档③ · 纯 JSON）

```echarts
{ "dataset": { "dimensions": ["语言", "星标", "份额"], "source": [ ["TypeScript", 96, 38], ["Rust", 91, 21], ["Go", 78, 17], ["Python", 88, 24] ] }, "xAxis": { "type": "category" }, "yAxis": { "type": "value" }, "legend": { "top": 4 }, "series": [ { "type": "bar", "encode": { "x": "语言", "y": "星标" }, "name": "星标(k)" }, { "type": "bar", "encode": { "x": "语言", "y": "份额" }, "name": "份额(%)" } ] }
```

## 22. 极坐标双值轴散点（档③ · 纯 JSON）

```echarts
{ "polar": {}, "angleAxis": { "startAngle": 90 }, "radiusAxis": { "max": 8 }, "tooltip": { "trigger": "item" }, "series": [{ "coordinateSystem": "polar", "name": "螺旋", "type": "line", "showSymbol": false, "data": [ [0, 0], [1, 1], [2, 1.8], [3, 2.6], [4, 3.4], [5, 4.2], [6, 5.0], [7, 5.8], [0.5, 6.4], [1.5, 6.9], [2.5, 7.4], [3.5, 7.8], [4.5, 7.6], [5.5, 7.2], [6.5, 6.6] ] }] }
```

## 23. 树图（档① · 官网旧版全脚本式，height=400）

```echarts height=400
const dom = document.getElementById('main')
const myChart = echarts.init(dom)
const option = {
  series: [{
    type: "tree",
    orient: "LR",
    roam: false,
    expandAndCollapse: false,
    initialTreeDepth: -1,
    symbolSize: 9,
    label: { position: "left", verticalAlign: "middle", align: "right" },
    leaves: { label: { position: "right", verticalAlign: "middle", align: "left" } },
    data: [{
      name: "mdmo",
      children: [
        { name: "core", children: [
          { name: "渲染", children: [{ name: "markdown" }, { name: "highlight" }, { name: "math" }] },
          { name: "图表", children: [{ name: "mermaid" }, { name: "echarts" }, { name: "shell" }] },
          { name: "annotate" }
        ] },
        { name: "chrome", children: [{ name: "content" }, { name: "background" }, { name: "popup" }] },
        { name: "vscode", children: [{ name: "extension" }, { name: "webview" }] }
      ]
    }]
  }]
}
if (option && typeof option === "object") {
  myChart.setOption(option)
}
```

## 24. 象形柱图（档③ · 内建符号，纯 JSON）

```echarts
{ "tooltip": {}, "xAxis": { "type": "category", "data": ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"] }, "yAxis": { "type": "value", "max": 60 }, "series": [{ "type": "pictorialBar", "symbol": "roundRect", "symbolRepeat": true, "symbolSize": ["62%", "34%"], "symbolMargin": 1, "symbolClip": true, "z": 10, "data": [34, 52, 28, 66, 41, 58, 47] }] }
```

## 25. timeline 组件轮播（档② · option 数组自动播放）

```echarts
const years = ["2023", "2024", "2025"]
const cats = ["core", "chrome", "vscode", "docs", "samples"]
const valueFor = (yi, ci) => Math.round(30 + 22 * Math.abs(Math.sin(yi * 1.3 + ci)) + ci * 6 - yi * 4)
const options = years.map((y, yi) => ({
  series: [{ data: cats.map((_, ci) => valueFor(yi, ci)) }]
}))
const option = {
  baseOption: {
    timeline: { data: years, autoplay: true, playInterval: 1600, top: 4 },
    xAxis: { type: "category", data: cats },
    yAxis: { type: "value", max: 80 },
    series: [{ type: "bar", itemStyle: { borderRadius: [4, 4, 0, 0] } }]
  },
  options: years.map((y, yi) => ({
    series: [{ data: cats.map((_, ci) => valueFor(yi, ci)) }]
  }))
}
```

## 26. 标注族 markLine / markPoint / markArea（档③ · 纯 JSON）

```echarts
{ "tooltip": { "trigger": "axis" }, "xAxis": { "type": "category", "data": ["Q1","Q2","Q3","Q4","Q5","Q6"] }, "yAxis": { "type": "value", "max": 90 }, "series": [{ "type": "bar", "data": [43, 61, 55, 72, 38, 66], "itemStyle": { "borderRadius": [4, 4, 0, 0] }, "markPoint": { "data": [{ "type": "max", "name": "峰值" }] }, "markLine": { "data": [ { "type": "average", "name": "均值" }, { "yAxis": 70, "name": "目标线" } ] }, "markArea": { "itemStyle": { "opacity": 0.12 }, "data": [[{ "yAxis": 55, "name": "达标区间" }, { "yAxis": 75 }]] } }] }
```

## 27. 嵌套双饼（档③ · 纯 JSON）

```echarts
{ "tooltip": { "trigger": "item" }, "legend": { "bottom": 4 }, "series": [ { "name": "大类", "type": "pie", "radius": ["0%", "38%"], "label": { "position": "inner", "fontSize": 11 }, "data": [ { "value": 104, "name": "前端" }, { "value": 76, "name": "后端" } ] }, { "name": "细分", "type": "pie", "radius": ["46%", "66%"], "label": { "show": false }, "data": [ { "value": 42, "name": "框架" }, { "value": 34, "name": "工程化" }, { "value": 28, "name": "运行时" }, { "value": 48, "name": "存储" } ] } ] }
```

## 28. 分段式 visualMap 散点（档③ · 纯 JSON）

```echarts
{ "tooltip": { "trigger": "item" }, "visualMap": { "type": "piecewise", "top": 8, "right": 8, "pieces": [ { "min": 60, "label": "优" }, { "min": 40, "max": 60, "label": "良" }, { "lt": 40, "label": "待改进" } ] }, "xAxis": { "type": "value", "name": "投入" }, "yAxis": { "type": "value", "name": "产出" }, "series": [{ "type": "scatter", "symbolSize": 13, "data": [ [22, 65], [30, 71], [38, 58], [45, 78], [52, 46], [58, 83], [64, 55], [70, 90], [26, 38], [33, 49], [41, 62], [49, 36], [55, 51], [61, 68], [68, 44], [74, 76], [18, 30], [27, 55], [36, 47], [44, 71], [51, 41], [59, 61], [66, 87], [72, 58] ] }] }
```
