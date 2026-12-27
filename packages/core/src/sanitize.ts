import DOMPurify from 'dompurify'

// 显式禁绝的标签；事件属性与 javascript: 等危险协议依赖 DOMPurify 默认行为剔除
const FORBID_TAGS = ['script', 'iframe', 'style', 'form', 'object', 'embed']

// 本地 md 预览以 file:/// 为 baseUrl，内部链接/图片解析出 file: 绝对 URL；
// DOMPurify 默认 URI 白名单（IS_ALLOWED_URI）不含 file: 会被剔除，此处仅扩入 file:，
// javascript:/vbscript:/data: 等危险协议仍被默认规则拦截（正则其余部分与默认一致）。
const ALLOWED_URI_REGEXP =
  /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|sms|cid|xmpp|matrix|file):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i

// 外链 target="_blank"：target 不在 DOMPurify 默认属性白名单，ADD_ATTR 放行；
// data-mdmo-href 依赖 data-* 默认放行（ALLOW_DATA_ATTR 默认 true），无需登记。
const ADD_ATTR = ['target']

export function sanitizeHtml(html: string): string {
  // 消毒是安全强制项：环境缺 DOM 实现时 DOMPurify.isSupported 为 false，
  // 此处必须显式失败而不是静默直通原始 HTML（Task 3 派发指针）
  if (!DOMPurify.isSupported) {
    throw new Error('DOMPurify unavailable: HTML sanitization is mandatory, refusing to pass raw HTML through')
  }
  return DOMPurify.sanitize(html, { FORBID_TAGS, ADD_ATTR, ALLOWED_URI_REGEXP })
}
