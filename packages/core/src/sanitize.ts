import DOMPurify from 'dompurify'

// 显式禁绝的标签；事件属性与 javascript: 等危险协议依赖 DOMPurify 默认行为剔除
const FORBID_TAGS = ['script', 'iframe', 'style', 'form', 'object', 'embed']

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, { FORBID_TAGS })
}
