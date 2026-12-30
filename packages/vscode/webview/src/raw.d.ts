// vite ?raw 导入（echarts 沙箱模板内联进 webview bundle）
declare module '*?raw' {
  const content: string
  export default content
}
