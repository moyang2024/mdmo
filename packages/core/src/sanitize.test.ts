import { it, expect } from 'vitest'
import { sanitizeHtml } from './sanitize'

it.each<[string, (v: string) => boolean]>([
  ['<script>alert(1)</script>hi', v => !v.includes('script') && v.includes('hi')],
  ['<img src=x onerror=alert(1)>', v => !v.includes('onerror')],
  ['<iframe src="//e.com"></iframe>', v => !v.includes('iframe')],
  ['<a href="javascript:alert(1)">x</a>', v => !v.includes('javascript:')],
  ['<a href="vbscript:msgbox(1)">x</a>', v => !v.includes('vbscript')],
  ['<details><summary>t</summary>b</details>', v => v.includes('<details>')],
  ['<kbd>Ctrl</kbd>', v => v.includes('<kbd>')],
])('消毒 %j', (input, check) => expect(check(sanitizeHtml(input))).toBe(true))
