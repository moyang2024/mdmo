// frontmatter 元数据提取与渲染(方案 B:GitHub 风元数据表)。
//
// 设计约束:
//   1. 纯内容检测(不看文件名):文档首行必须是独立 `---`(容尾随空白),有独立 `---` 闭栏才算;
//      否则一律 null,按普通文档渲染。
//   2. 最小 YAML 子集:顶层标量/行内数组 [a, b]/块状数组(缩进 - 项)/一层嵌套(拍平为 key.sub)。
//      病态输入(未闭合行内数组、块内混用子键与短横线项、嵌套超一层、短横线项未缩进等)
//      一律返回 null → 调用方回退现状渲染(两条 hr + 原文),维持「渲染绝不抛」。
//   3. 不引入 YAML 依赖;值类型只有 string 与 string[](数字/布尔按原样字符串)。

export type FrontmatterValue = string | string[]
export type FrontmatterData = Record<string, FrontmatterValue>

export interface Frontmatter {
  data: FrontmatterData
  body: string
}

// 每行统一视图:原始行 + trimEnd 后文本(闭栏判定容尾随空白,\r 同路剥离)
interface Line {
  indent: number
  text: string // trim 后内容
  raw: string
}

function toLines(block: string): Line[] {
  return block.split('\n').map(raw => {
    const noCr = raw.replace(/\r$/, '')
    const trimmed = noCr.trim()
    return { indent: noCr.length - noCr.trimStart().length, text: trimmed, raw: noCr }
  })
}

// 剥成对外层成对引号('...' 或 "...")
function unquote(s: string): string {
  if (s.length >= 2 && ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))) {
    return s.slice(1, -1)
  }
  return s
}

// 行内数组 [a, b, c];未闭合/缺尾括号返回 null。空 [] 合法,返回空数组。
function parseFlowArray(s: string): string[] | null {
  if (!s.startsWith('[')) return null
  if (!s.endsWith(']')) return null
  const inner = s.slice(1, -1)
  if (inner.trim() === '') return []
  return inner.split(',').map(item => unquote(item.trim()))
}

// 标量值:剥引号后原样字符串(全行注释已在行级跳过;值内 # 不作注释处理——无歧义消解能力)
function parseScalar(s: string): string {
  return unquote(s)
}

interface ParseOutcome {
  data: FrontmatterData
  next: number // 下一个待解析行号
}

// 解析一段「同级条目」:parentIndent 为父级缩进(顶层 -1),只允许嵌套一层。
// depth 0 = 顶层;depth 1 = 某顶层空值键的子块(只许标量/行内数组叶子)。
function parseEntries(lines: Line[], start: number, parentIndent: number, depth: number): ParseOutcome | null {
  const data: FrontmatterData = {}
  let i = start
  while (i < lines.length) {
    const line = lines[i]
    if (line.text === '' || line.text.startsWith('#')) {
      i++
      continue
    }
    if (line.indent <= parentIndent) break // 同级区结束
    const m = line.text.match(/^([^:]+):(.*)$/)
    if (!m) return null // 没有 key: value 结构 → 病态
    const key = m[1].trim()
    const rest = m[2].trim()
    if (!key) return null

    if (rest.startsWith('[')) {
      const arr = parseFlowArray(rest)
      if (arr === null) return null
      data[key] = arr
      i++
      continue
    }

    if (rest !== '') {
      data[key] = parseScalar(rest)
      i++
      continue
    }

    // rest 为空 → 块值:看后续缩进更深的连续行
    let j = i + 1
    while (j < lines.length && (lines[j].text === '' || lines[j].text.startsWith('#'))) j++
    if (j >= lines.length || lines[j].indent <= line.indent) {
      data[key] = '' // 空块值(无子内容)
      i++
      continue
    }

    const childIndent = lines[j].indent
    const isDashItem = lines[j].text.startsWith('- ')
    const isSubEntry = /^[^:]+:/.test(lines[j].text)

    if (isDashItem) {
      const items: string[] = []
      while (j < lines.length && lines[j].text !== '' && lines[j].indent > line.indent) {
        const t = lines[j].text
        if (lines[j].indent !== childIndent || !t.startsWith('- ')) return null // 缩进不齐/非短横线项
        items.push(parseScalar(t.slice(2).trim()))
        j++
      }
      data[key] = items
      i = j
      continue
    }

    if (isSubEntry) {
      if (depth > 0) return null // 嵌套超过一层 → 病态
      const sub = parseEntries(lines, j, line.indent, depth + 1)
      if (sub === null) return null
      for (const [subKey, subVal] of Object.entries(sub.data)) {
        data[`${key}.${subKey}`] = subVal
      }
      i = sub.next
      continue
    }

    return null // 子块既非短横线项也非 key: value → 病态
  }
  return { data, next: i }
}

// 提取并解析文档开头 frontmatter;无 frontmatter 或解析失败均返回 null。
const BOM = String.fromCharCode(0xfeff)

// 提取并解析文档开头 frontmatter;无 frontmatter 或解析失败均返回 null。
export function extractFrontmatter(src: string): Frontmatter | null {
  const body0 = src.startsWith(BOM) ? src.slice(1) : src
  const lines = toLines(body0)
  if (lines.length === 0 || lines[0].raw.trimEnd() !== '---') return null
  let close = -1
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].raw.trimEnd() === '---') {
      close = i
      break
    }
  }
  if (close < 0) return null
  const parsed = parseEntries(lines.slice(1, close), 0, -1, 0)
  if (parsed === null) return null
  const body = lines
    .slice(close + 1)
    .map(l => l.raw)
    .join('\n')
  return { data: parsed.data, body }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// code 芯片长度上限:无空白的长串(典型是无 ASCII 空格的中文散文、URL)不是 token,
// 包芯片会变成横贯全表的巨型色块,一律回落纯文本
const MAX_TOKEN_LEN = 20

// 方案 B 渲染:mdmo 风格键值表。
// 值形态规则(与定稿 mockup 一致):数组 → 芯片组;散文(含空白)或超长无空白串 → 纯文本;
// 短单 token → <code>(复用 .mdmo 行内代码芯片样式)。键与值一律 HTML 转义。
export function renderFrontmatterTable(data: FrontmatterData): string {
  const keys = Object.keys(data)
  if (keys.length === 0) return ''
  const rows = keys.map(key => {
    const value = data[key]
    let cell: string
    if (Array.isArray(value)) {
      const chips = value.map(item => `<span class="mdmo-fm__chip">${escapeHtml(item)}</span>`).join('')
      cell = `<span class="mdmo-fm__chips">${chips}</span>`
    } else if (/\s/.test(value) || value.length > MAX_TOKEN_LEN) {
      cell = escapeHtml(value)
    } else {
      cell = `<code>${escapeHtml(value)}</code>`
    }
    return `<tr><th scope="row">${escapeHtml(key)}</th><td>${cell}</td></tr>`
  })
  return `<table class="mdmo-fm">${rows.join('')}</table>`
}
