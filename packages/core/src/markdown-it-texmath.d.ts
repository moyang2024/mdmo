// markdown-it-texmath 不随包提供类型，也无对应 @types 包，此处补充最小声明（参照 task-lists d.ts 模式）。
declare module 'markdown-it-texmath' {
  import type { PluginWithOptions } from 'markdown-it'
  import type katex from 'katex'

  interface TexmathOptions {
    engine: typeof katex
    delimiters: string
    katexOptions?: katex.KatexOptions
  }

  const texmath: PluginWithOptions<TexmathOptions>
  export default texmath
}
