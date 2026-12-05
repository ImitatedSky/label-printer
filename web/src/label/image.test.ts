import { describe, expect, it } from 'vitest'
import { toMono } from './image'
import { snap } from './snap'
import { R } from './templates'

describe('toMono', () => {
  it('門檻：比 level 暗的點變黑', () => {
    expect([...toMono([0, 100, 127, 128, 255], 5, 1, 'threshold', 128)]).toEqual([1, 1, 1, 0, 0])
  })

  it('抖動：50% 灰約一半黑點；全白全黑不變', () => {
    const n = 64 * 64
    const half = toMono(new Array(n).fill(128), 64, 64, 'dither', 128).reduce((a, b) => a + b, 0) / n
    expect(half).toBeGreaterThan(0.4)
    expect(half).toBeLessThan(0.6)
    expect(toMono(new Array(n).fill(255), 64, 64, 'dither', 128).every((v) => v === 0)).toBe(true)
    expect(toMono(new Array(n).fill(0), 64, 64, 'dither', 128).every((v) => v === 1)).toBe(true)
  })

  it('深淺：level 越大越黑', () => {
    const n = 32 * 32, gray = new Array(n).fill(160)
    const count = (lv: number) => toMono(gray, 32, 32, 'dither', lv).reduce((a, b) => a + b, 0)
    expect(count(200)).toBeGreaterThan(count(128))
  })
})

describe('snap', () => {
  const els = [R(100, 100, 50, 50), R(0, 0, 10, 10)]
  it('靠近標籤中線會吸過去並回報參考線', () => {
    expect(snap(1, 158, 300, 0, 10, els, 320, 480)).toMatchObject({ x: 160, v: 160 })
  })
  it('靠近另一個元素的邊會對齊', () => {
    expect(snap(1, 30, 104, 10, 10, els, 320, 480)).toMatchObject({ y: 100, h: 100 })
  })
  it('離太遠不動', () => {
    expect(snap(1, 30, 30, 10, 10, els, 320, 480)).toEqual({ x: 30, y: 30, v: undefined, h: undefined })
  })
})
