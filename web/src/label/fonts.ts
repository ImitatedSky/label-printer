import type { TextEl } from './types'

// 字型清單：系統字型離線可用；其餘從 Google Fonts 載入（index.html 的 <link>），沒網路時退回正黑體
export const FONTS = [
  { id: 'jhenghei', label: '正黑體', css: '"Microsoft JhengHei","Noto Sans TC"' },
  { id: 'huninn', label: '粉圓', css: '"Huninn"' },
  { id: 'iansui', label: '芫荽', css: '"Iansui"' },
  { id: 'wenkai', label: '霞鶩文楷', css: '"LXGW WenKai TC"' },
  { id: 'goround', label: '圓體', css: '"Chiron GoRound TC"' },
  { id: 'serif', label: '思源宋體', css: '"Noto Serif TC"' },
  { id: 'kai', label: '標楷體', css: '"DFKai-SB","BiauKai"' },
  { id: 'pacifico', label: 'Pacifico（英文草寫）', css: '"Pacifico"' },
  { id: 'caveat', label: 'Caveat（英文手寫）', css: '"Caveat"' },
] as const

export type FontId = (typeof FONTS)[number]['id']

const FALLBACK = '"Microsoft JhengHei","Noto Sans TC",sans-serif'
export const fontFamily = (id?: string) => `${(FONTS.find((f) => f.id === id) ?? FONTS[0]).css},${FALLBACK}`
export const fontString = (e: Pick<TextEl, 'font' | 'bold' | 'italic'>, size: number) =>
  `${e.italic ? 'italic ' : ''}${e.bold ? 'bold ' : ''}${size}px ${fontFamily(e.font)}`

// 網路字型要用到才下載（中文字型按字分批），畫布不會自己觸發，所以畫之前先要，載好再通知重畫
const listeners = new Set<() => void>()
export const onFontLoad = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb) } }
const pending = new Set<string>()

export function requestFont(font: string, text: string) {
  if (!text || document.fonts.check(font, text)) return
  const key = font + '|' + text
  if (pending.has(key)) return
  pending.add(key)
  document.fonts.load(font, text).catch(() => []).then(() => listeners.forEach((cb) => cb()))
}

// 列印前等字型下載完，否則會印成備用字型
export async function loadFonts(els: { font: string; text: string }[]) {
  await Promise.all(els.map((e) => document.fonts.load(e.font, e.text).catch(() => [])))
}
