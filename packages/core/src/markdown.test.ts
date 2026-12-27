import { describe, it, expect } from 'vitest'
import { createMd } from './markdown'

describe('GFM 管线', () => {
  const md = createMd()
  it('表格渲染', () => expect(md.render('|a|b|\n|-|-|\n|1|2|\n')).toContain('<table>'))
  it('任务列表复选框', () => expect(md.render('- [x] done')).toContain('<input'))
  it('删除线', () => expect(md.render('~~s~~')).toContain('<s>'))
  it('自动链接', () => expect(md.render('https://a.com')).toContain('<a href="https://a.com"'))
  it('typographer 关闭：直引号不改写', () => {
    // DOMPurify 消毒会将文本节点中的 &quot; 实体规范化为字面直引号，故断言语义而非实体形式
    const html = md.render('say "hi"')
    expect(html).toContain('"hi"')
    expect(html).not.toContain('“')
  })
  it('畸形输入不抛错', () => {
    expect(() => md.render('```unclosed\n\n|broken|table\n> > > deep')).not.toThrow()
  })
})

describe('消毒接入管线', () => {
  const md = createMd()
  it('script 被剔除且 strong 存活', () => {
    // 简报输入 '<script>1</script>**b**' 为单行：html:true 下整行被 html_block 吞为原始 HTML，
    // '**b**' 永远不会变成 <strong>（消毒前亦然），故用空行分块以保留「无 script 且有 <strong>」断言。
    const html = md.render('<script>1</script>\n\n**b**')
    expect(html).not.toContain('script')
    expect(html).toContain('<strong>')
  })
  it('单行输入 script 被剔除（简报原始输入）', () => {
    const html = md.render('<script>1</script>**b**')
    expect(html).not.toContain('script')
  })
  it('任务列表复选框经消毒后存活', () => {
    const html = md.render('- [x] done')
    expect(html).toContain('<input')
    expect(html).toContain('type="checkbox"')
  })
})
