import { describe, expect, it } from 'vitest'
import { fieldNames, fill, fitTemplate, labelDots, toBits, toPath } from './render'
import { BUILTIN } from './templates'
import { DEFAULT_SETTINGS } from './types'

describe('label helpers', () => {
  it('40×60mm 直式是 320×480 點，橫式對調', () => {
    expect(labelDots(DEFAULT_SETTINGS)).toEqual({ cw: 320, ch: 480 })
    expect(labelDots({ ...DEFAULT_SETTINGS, orient: 'l' })).toEqual({ cw: 480, ch: 320 })
  })

  it('欄位：依出現順序、不重複，含 QR 內容', () => {
    const wifi = BUILTIN.find((t) => t.name === 'WiFi')!
    expect(fieldNames(wifi.els)).toEqual(['名稱', '密碼'])
    expect(fill('密碼 {密碼}{沒有}', { 密碼: '123' })).toBe('密碼 123')
    const d = new Date()
    expect(fill('{今天}', {})).toBe(`${d.getMonth() + 1}/${d.getDate()}`)
    expect(fieldNames([{ t: 'text', x: 0, y: 0, w: 1, h: 1, text: '{今天}{品名}', size: 10, bold: false, align: 'left' }])).toEqual(['品名'])
  })

  it('預設紙張下範本不縮放', () => {
    const t = BUILTIN[0]
    expect(fitTemplate(t, DEFAULT_SETTINGS)).toEqual(t.els)
  })

  it('toBits：暗點為 1、高位在左，偏移會整列移動', () => {
    const W = 16, H = 3, rgba = new Uint8ClampedArray(W * H * 4).fill(255)
    const dark = (x: number, y: number) => rgba.fill(0, (y * W + x) * 4, (y * W + x) * 4 + 3)
    dark(0, 0); dark(9, 1)
    expect([...toBits(rgba, W, H).data]).toEqual([0x80, 0, 0, 0x40, 0, 0])
    expect([...toBits(rgba, W, H, 1).data]).toEqual([0, 0, 0x80, 0, 0, 0x40])
    expect([...toBits(rgba, W, H, -1).data]).toEqual([0, 0x40, 0, 0, 0, 0])
  })

  it('toPath：水平線外框留線寬，點換成 0～1 比例', () => {
    const p = toPath([10, 50, 110, 50], 4)
    expect(p).toMatchObject({ x: 8, y: 48, w: 104, h: 4 })
    expect(p.pts.map((v) => +v.toFixed(3))).toEqual([0.019, 0.5, 0.981, 0.5])
  })
})
