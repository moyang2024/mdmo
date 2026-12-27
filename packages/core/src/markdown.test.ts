import { describe, it, expect } from 'vitest'
import { createMd } from './markdown'

describe('GFM 管线', () => {
  const md = createMd()
  it('表格渲染', () => expect(md.render('|a|b|\n|-|-|\n|1|2|\n')).toContain('<table>'))
  it('任务列表复选框', () => expect(md.render('- [x] done')).toContain('<input'))
  it('删除线', () => expect(md.render('~~s~~')).toContain('<del>'))
  it('自动链接', () => expect(md.render('https://a.com')).toContain('<a href="https://a.com"'))
  it('typographer 关闭：直引号不改写', () => expect(md.render('say "hi"')).toContain('&quot;hi&quot;'))
  it('畸形输入不抛错', () => {
    expect(() => md.render('```unclosed\n\n|broken|table\n> > > deep')).not.toThrow()
  })
})
