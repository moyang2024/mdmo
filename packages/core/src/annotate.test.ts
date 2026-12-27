import { afterEach, describe, expect, it } from 'vitest'
import { mountAnnotate } from './annotate'

afterEach(() => { mountAnnotate().remove() })

function click(el: Element): void { el.dispatchEvent(new MouseEvent('click', { bubbles: true })) }
function pressEsc(): void { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })) }

describe('挂载幂等', () => {
  it('首挂返回 mdmo-annotate 根，全文档唯一', () => {
    const root = mountAnnotate()
    expect(root.className).toBe('mdmo-annotate')
    expect(document.querySelectorAll('.mdmo-annotate')).toHaveLength(1)
    expect(root.querySelector('.mdmo-annotate-fab')).toBeTruthy()
    expect(root.querySelector('.mdmo-annotate-layer svg')).toBeTruthy()
    expect(root.querySelector('.mdmo-annotate-bar')).toBeTruthy()
  })
  it('重复 mount 返回同一节点且不产生第二实例', () => {
    const a = mountAnnotate(); const b = mountAnnotate()
    expect(b).toBe(a)
    expect(document.querySelectorAll('.mdmo-annotate')).toHaveLength(1)
  })
  it('换宿主重挂：节点跟到新宿主且 SVG 尺寸同步文档', () => {
    const root = mountAnnotate()
    const newBody = document.createElement('body')
    document.documentElement.replaceChild(newBody, document.body)
    Object.defineProperty(document.documentElement, 'scrollWidth', { configurable: true, value: 1234 })
    Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 5678 })
    mountAnnotate()
    expect(root.parentElement).toBe(newBody)
    const svg = newBody.querySelector('.mdmo-annotate-svg')!
    expect(svg.getAttribute('viewBox')).toBe('0 0 1234 5678')
  })
})

describe('模式切换', () => {
  it('点 FAB 进入激活态', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    expect(root.classList.contains('mdmo-annotate--active')).toBe(true)
  })
  it('Esc 退出回 idle', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    expect(root.classList.contains('mdmo-annotate--active')).toBe(true) // 先证进入，退出断言才有效
    pressEsc()
    expect(root.classList.contains('mdmo-annotate--active')).toBe(false)
  })
  it('「退出」按钮同效', () => {
    const root = mountAnnotate()
    click(root.querySelector('.mdmo-annotate-fab')!)
    expect(root.classList.contains('mdmo-annotate--active')).toBe(true)
    click(root.querySelector('.mdmo-annotate-exit')!)
    expect(root.classList.contains('mdmo-annotate--active')).toBe(false)
  })
})
