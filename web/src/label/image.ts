// 圖片元素：熱感印表機只有黑白兩色，照片要先轉成黑白點才印得出層次
import type { ImgEl } from './types'

export type MonoMode = 'dither' | 'threshold'

// 灰階（0 黑～255 白）→ 每點 1 = 黑。dither 用 Floyd–Steinberg 把誤差擴散到鄰點；level 是深淺（越大越黑）
export function toMono(gray: ArrayLike<number>, w: number, h: number, mode: MonoMode, level: number): Uint8Array {
  const out = new Uint8Array(w * h)
  if (mode === 'threshold') {
    for (let i = 0; i < w * h; i++) out[i] = gray[i] < level ? 1 : 0
    return out
  }
  const g = Float32Array.from(gray, (v) => v - (level - 128)) // 深淺平移，128 = 不變，越大越黑（跟門檻模式一致）
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, black = g[i] < 128, err = g[i] - (black ? 0 : 255)
    out[i] = black ? 1 : 0
    if (x + 1 < w) g[i + 1] += (err * 7) / 16
    if (y + 1 < h) {
      if (x > 0) g[i + w - 1] += (err * 3) / 16
      g[i + w] += (err * 5) / 16
      if (x + 1 < w) g[i + w + 1] += err / 16
    }
  }
  return out
}

// 圖片快取：解碼是非同步的，載好後通知畫面重畫
const images = new Map<string, HTMLImageElement>()
const listeners = new Set<() => void>()
export const onImageLoad = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb) } }

function getImage(src: string): HTMLImageElement | undefined {
  let img = images.get(src)
  if (!img) {
    img = new Image()
    img.onload = () => listeners.forEach((cb) => cb())
    img.src = src
    images.set(src, img)
  }
  return img.complete && img.naturalWidth ? img : undefined
}

// 列印前確保所有圖片都解碼完，否則會印出空白
export async function preloadImages(srcs: string[]) {
  await Promise.all(srcs.map((s) => { getImage(s); return images.get(s)!.decode().catch(() => {}) }))
}

// 依元素大小與深淺做好的黑白點畫布；同樣參數重用，拖曳時不用每格重算
const monoCache = new Map<string, HTMLCanvasElement>()
export function monoCanvas(e: ImgEl): HTMLCanvasElement | undefined {
  const img = getImage(e.src)
  if (!img) return undefined
  const w = Math.max(1, Math.round(e.w)), h = Math.max(1, Math.round(e.h))
  const key = `${e.src.length}:${e.src.slice(-32)}|${w}|${h}|${e.mode}|${e.level}`
  let c = monoCache.get(key)
  if (c) return c
  c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h) // 透明背景當白色
  ctx.drawImage(img, 0, 0, w, h)
  const px = ctx.getImageData(0, 0, w, h)
  const gray = new Uint8ClampedArray(w * h)
  for (let i = 0; i < w * h; i++) gray[i] = 0.299 * px.data[i * 4] + 0.587 * px.data[i * 4 + 1] + 0.114 * px.data[i * 4 + 2]
  const mono = toMono(gray, w, h, e.mode, e.level)
  for (let i = 0; i < w * h; i++) { const v = mono[i] ? 0 : 255; px.data.fill(v, i * 4, i * 4 + 3); px.data[i * 4 + 3] = 255 }
  ctx.putImageData(px, 0, 0)
  if (monoCache.size > 60) monoCache.clear()
  monoCache.set(key, c)
  return c
}

// 讀取使用者選的圖片，縮到長邊 640 點以內（標籤最大也才 480 點），存檔才不會太大
export function readImageFile(file: File): Promise<{ src: string; w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve({ src: c.toDataURL('image/png'), w: c.width, h: c.height })
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('無法讀取這張圖片')) }
    img.src = url
  })
}
