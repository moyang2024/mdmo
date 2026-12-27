import { describe, it, expect } from 'vitest'
import { createMd, type RenderEnv } from './markdown'

describe('资产与链接钩子', () => {
  const md = createMd()
  const base: RenderEnv = { baseUrl: 'file:///d/note/' }

  // —— 简报四条（逐字）——

  it('md 相对链接改写+data 属性', () => {
    const h = md.render('[x](./b.md)', base)
    expect(h).toContain('href="file:///d/note/b.md"')
    expect(h).toContain('data-mdmo-href="./b.md"')
  })
  it('外链 target blank', () => expect(md.render('[g](https://a.com)', base)).toContain('target="_blank"'))
  it('图片走 resolveAssetPath 占位符', () => {
    const h = md.render('![a](./i.png)', { ...base, resolveAssetPath: (r: string) => `__mdmo_asset_${r}__` })
    expect(h).toContain('src="__mdmo_asset_./i.png__"')
  })
  it('无 baseUrl 保持原 ref', () => expect(md.render('![a](./i.png)')).toContain('src="./i.png"'))

  // —— 补充：../ 上级路径、resolveLink 覆盖、外链不带 data 属性 ——

  it('上级路径 ../ 经 new URL 解析且 file: src 存活消毒', () => {
    const h = md.render('![a](../x/i.png)', base)
    expect(h).toContain('src="file:///d/x/i.png"')
  })
  it('resolveLink 覆盖 href 且 data-mdmo-href 仍为原始 ref', () => {
    // 宿主钩子典型返回占位符（渲染后再映射），占位符须原样通过消毒
    const h = md.render('[x](./b.md)', { ...base, resolveLink: (r: string) => `__mdmo_link_${r}__` })
    expect(h).toContain('href="__mdmo_link_./b.md__"')
    expect(h).toContain('data-mdmo-href="./b.md"')
    expect(h).not.toContain('href="file:///d/note/b.md"')
  })
  it('外链 rel=noopener 且不带 data-mdmo-href', () => {
    const h = md.render('[g](https://a.com)', base)
    expect(h).toContain('rel="noopener"')
    expect(h).not.toContain('data-mdmo-href')
  })
  it('内部 md 链接无 baseUrl 且无钩子：href 保持原 ref，data 属性仍在', () => {
    const h = md.render('[x](./b.md)')
    expect(h).toContain('href="./b.md"')
    expect(h).toContain('data-mdmo-href="./b.md"')
  })

  // —— 自审回归：页内锚点与 mailto 不被误改写 ——

  it('页内锚点 #sec 不被改写', () => {
    const h = md.render('[s](#sec)', base)
    expect(h).toContain('href="#sec"')
    expect(h).not.toContain('data-mdmo-href')
    expect(h).not.toContain('target=')
  })
  it('mailto: 不加 target', () => {
    const h = md.render('[m](mailto:a@b.c)', base)
    expect(h).toContain('href="mailto:a@b.c"')
    expect(h).not.toContain('target=')
  })
  it('data-mdmo-href 经 DOMPurify 默认配置存活（data-* 放行）', () => {
    const h = md.render('[x](./b.md)', base)
    expect(h).toContain('data-mdmo-href="./b.md"')
  })

  // —— 病态协议相对 ref（Task 9 必做修复）：URL 解析失败回退原 ref，渲染绝不抛 ——

  it('病态协议相对图片 ref 不抛错且保留原 ref', () => {
    const h = md.render('![i](//[bad)', base)
    expect(h).toContain('src="//%5Bbad"')
    expect(h).not.toContain('file:///')
  })

  it('病态协议相对链接 ref 不抛错且保留原 ref', () => {
    const h = md.render('[x](//[bad/x.md)', base)
    expect(h).toContain('//%5Bbad/x.md')
    expect(h).not.toContain('file:///')
    expect(h).toContain('data-mdmo-href="//%5Bbad/x.md"')
  })

  it('resolveLink 钩子优先于病态 ref（不走 URL 构造）', () => {
    const h = md.render('![i](//[bad)', { ...base, resolveAssetPath: () => '__mdmo_asset__' })
    expect(h).toContain('src="__mdmo_asset__"')
  })

  // —— 裸 HTML img：与 markdown 图片规则同一资产解析契约（终审跟进 #3）——

  it('裸 HTML img src 走 resolveAssetPath 钩子', () => {
    const h = md.render('<img src="./pic.png">', { ...base, resolveAssetPath: (r: string) => `__mdmo_asset_${r}__` })
    expect(h).toContain('src="__mdmo_asset_./pic.png__"')
  })
  it('裸 HTML img 无钩子时按 baseUrl 绝对化', () => {
    expect(md.render('<img src="./pic.png">', base)).toContain('src="file:///d/note/pic.png"')
  })
  it('裸 HTML img 无 baseUrl 保持原 ref', () => {
    expect(md.render('<img src="./pic.png">')).toContain('src="./pic.png"')
  })
  it('裸 HTML img 远程 src 同样过钩子（与 markdown 图片契约一致）', () => {
    const h = md.render('<img src="https://a.com/x.png">', { ...base, resolveAssetPath: (r: string) => `P(${r})` })
    expect(h).toContain('src="P(https://a.com/x.png)"')
  })
})
