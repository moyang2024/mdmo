/**
 * echarts 沙箱求值逻辑（纯逻辑层，与 DOM/iframe 无关）。
 *
 * 供沙箱 IIFE 入口与 vitest 共用：echarts 与 document 均以参数注入，
 * 本层不 import 色板与 echarts 包本身。
 */

/** 沙箱内暴露给图源脚本的 `echarts` 形状（真实 echarts 的最小子集 + 开放成员） */
export interface SandboxEcharts {
  init(dom?: unknown, theme?: unknown, opts?: unknown): {
    setOption(o: unknown): void
    resize(): void
  }
  /** 沙箱入口在任何求值前做 'default'/'mdmo' 双保险注册（决策 14）；透传直达真 echarts */
  registerTheme(name: unknown, theme: unknown): void
  [k: string]: unknown
}

export interface EvalResult {
  ok: boolean
  error?: string
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/**
 * document 劫持 shim：透传真 document，仅拦 `getElementById`——
 * 查无此 id（真 document 返回 null）一律返回本图容器，
 * 让官网旧脚本的 `document.getElementById("main")` 落到自己的图位上。
 * 除 get 外不加任何 trap，行为面最小。
 */
export function buildDocumentShim(doc: Document, container: HTMLElement): Document {
  return new Proxy(doc, {
    get(target, prop) {
      if (prop === 'getElementById') {
        return (id: string) => target.getElementById(id) ?? container
      }
      const value = Reflect.get(target, prop, target)
      // 函数绑回真 document，保证非劫持成员行为与真对象完全一致
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
}

/**
 * echarts 透传代理：全部成员透传真 echarts，仅包装 `init`——
 * dom 缺省补 container、theme 缺省补 theme、opts 无 renderer 时补 renderer
 * （作者显式参数一律优先）。每次 init 触发 onInit(dom) 通知宿主。
 * 除 get 外不加任何 trap。
 */
export function buildEchartsProxy(
  real: SandboxEcharts,
  opts: {
    renderer: string
    theme: string
    container: HTMLElement
    onInit: (dom: unknown) => void
  },
): SandboxEcharts {
  const wrappedInit = (dom?: unknown, theme?: unknown, initOpts?: unknown) => {
    // null 与 undefined 同视为缺省：shim 下 getElementById 永不返回 null，
    // 作者手写 null/undefined 均视同未提供
    const finalDom = dom == null ? opts.container : dom
    const finalTheme = theme == null ? opts.theme : theme
    const finalOpts =
      initOpts != null && (initOpts as { renderer?: unknown }).renderer
        ? initOpts
        : { ...(initOpts as object), renderer: opts.renderer }
    opts.onInit(finalDom)
    return real.init.call(real, finalDom, finalTheme, finalOpts)
  }
  const bound = new Map<PropertyKey, unknown>()
  return new Proxy(real, {
    get(target, prop) {
      if (prop === 'init') return wrappedInit
      const value = Reflect.get(target, prop, target)
      if (typeof value !== 'function') return value
      // 绑回真 echarts 并缓存，保持函数身份稳定（透传保真）
      let fn = bound.get(prop)
      if (!fn) {
        fn = value.bind(target)
        bound.set(prop, fn)
      }
      return fn
    },
  })
}

/**
 * init 观察代理：只记录「init 是否被调用」用于档①判定，对参数**全透明**——
 * 不能复用 buildEchartsProxy 做探针：它会把缺省参数填成占位值，反而遮蔽
 * 上游 proxy（注入的 echarts）按真实主题/renderer 的补缺。除 get 外不加 trap。
 */
function buildInitTap(echarts: SandboxEcharts, onCall: () => void): SandboxEcharts {
  const bound = new Map<PropertyKey, unknown>()
  return new Proxy(echarts, {
    get(target, prop) {
      if (prop === 'init') {
        return (dom?: unknown, theme?: unknown, opts?: unknown) => {
          onCall()
          return (target.init as SandboxEcharts['init']).call(target, dom, theme, opts)
        }
      }
      const value = Reflect.get(target, prop, target)
      if (typeof value !== 'function') return value
      let fn = bound.get(prop)
      if (!fn) {
        fn = value.bind(target)
        bound.set(prop, fn)
      }
      return fn
    },
  })
}

/** 非 null 的对象即视为图表 option（档②③ 的判定） */
function isOptionLike(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object'
}

/**
 * 档②③ 共用：经由**注入的 echarts**（上游 proxy）init+set——
 * 让主题/renderer 缺省注入与 onInit 通知走同一条链，档②③ 与档①语义一致。
 */
function initAndSet(echarts: SandboxEcharts, container: HTMLElement, option: unknown): EvalResult {
  try {
    echarts.init(container).setOption(option)
    return { ok: true }
  } catch (err) {
    return { ok: false, error: errorMessage(err) }
  }
}

/**
 * 三档求值合同（单遍执行，不做插桩重跑）：
 *   ① 脚本自管（执行期间触发 init → onInit）→ ok
 *   ② 脚本返回 option 对象 → 代其 init+set → ok
 *   ③ 未 init 未返回 → 以表达式位再求值一次
 *     （JSON/对象字面量在语句位是非法块，必须回到 `return (src)` 表达式位）
 *   throw（运行时）/ 空源码 / 全路未命中 → { ok:false, error }
 */
export function evaluateChartSource(source: string, echarts: SandboxEcharts, container: HTMLElement): EvalResult {
  if (source.trim() === '') {
    return { ok: false, error: '空图源：未提供任何图表代码' }
  }

  // 注入的 echarts 已是上游 proxy（补缺真实主题/renderer + onInit 通知），
  // 本层只套一层透明 init 观察代理做档①判定；档②③ 的 init+set 直接走
  // 注入实例，保证档②③ 与档① 的 onInit 语义一致。
  let inited = false
  const wired = buildInitTap(echarts, () => {
    inited = true
  })
  const docShim = buildDocumentShim(document, container)

  // 构造失败（SyntaxError）≠ 运行时 throw：JSON/对象字面量在语句位是
  // 非法块，构造期即炸——落档③ 表达式位；而运行时 throw 是脚本自身
  // 出错，如实上报，不再兜底（否则 throw 用例的 error 会被档③ 的
  // SyntaxError 覆盖）。
  let fn: ((echarts: SandboxEcharts, document: Document) => unknown) | null = null
  try {
    fn = new Function(
      'echarts',
      'document',
      source + '\n;return typeof option !== "undefined" ? option : undefined',
    ) as (echarts: SandboxEcharts, document: Document) => unknown
  } catch {
    // 语句位解析失败 → 档③
  }
  let returned: unknown
  if (fn) {
    try {
      returned = fn(wired, docShim)
    } catch (err) {
      return { ok: false, error: errorMessage(err) }
    }
  }

  // 档①：脚本自管 init/setOption
  if (inited) return { ok: true }

  // 档②：脚本返回了 option 对象 → 代其 init+set
  if (isOptionLike(returned)) {
    return initAndSet(echarts, container, returned)
  }

  // 档③：未 init 未返回未 throw → 回到表达式位求值
  try {
    const expr = new Function('return (' + source + ')')()
    if (isOptionLike(expr)) {
      return initAndSet(echarts, container, expr)
    }
  } catch (err) {
    return { ok: false, error: errorMessage(err) }
  }
  return { ok: false, error: '图源既未自建图表也未产出 option 对象' }
}
