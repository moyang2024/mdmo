// markdown-it-task-lists 不随包提供类型，也无对应 @types 包，此处补充最小声明。
declare module 'markdown-it-task-lists' {
  import type { PluginSimple } from 'markdown-it'

  const taskLists: PluginSimple
  export default taskLists
}
