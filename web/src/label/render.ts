import qrcode from 'qrcode-generator'
import JsBarcode from 'jsbarcode'
import type { Raster } from '../printer/protocol'
import { fontString, requestFont } from './fonts'
import { monoCanvas } from './image'
import type { CodeEl, El, PathEl, Settings, Template, TextEl, Values } from './types'

// QR 內容要支援中文；qrcode-generator 2.x 預設只取字元的低 8 位
qrcode.stringToBytes = (s: string) => Array.from(new TextEncoder().encode(s))

const DPI = 203
const mmToDots = (mm: number) => Math.round((mm * DPI) / 25.4)

// 寬度取 8 的倍數，因為每行要整除成位元組
export function labelDots(s: Pick<Settings, 'w' | 'h' | 'orient'>) {
  const w = Math.round(mmToDots(s.w) / 8) * 8, h = mmToDots(s.h)
  return s.orient === 'l' ? { cw: h, ch: w } : { cw: w, ch: h }
}

// 自動欄位：不用填，顯示與列印時才算，所以印出來就是當天
const AUTO: Record<string, () => string> = {
  今天: () => { const d = new Date(); return `${d.getMonth() + 1}/${d.getDate()}` },
}

export const fill = (s: string, values: Values) => s.replace(/\{([^{}]+)\}/g, (_, k: string) => values[k] ?? AUTO[k]?.() ?? '')

export function fieldNames(els: El[]): string[] {
  const names = new Set<string>()
  for (const e of els) {
    const s = e.t === 'text' ? e.text : e.t === 'qr' || e.t === 'bar' ? e.data : ''
    for (const m of s.matchAll(/\{([^{}]+)\}/g)) if (!(m[1] in AUTO)) names.add(m[1])
  }
  return [...names]
}

// 範本以 320×480（橫式 480×320）設計，紙張尺寸不同時等比縮放
export function fitTemplate(t: Template, s: Settings): El[] {
  const { cw, ch } = labelDots({ ...s, orient: t.orient })
  const bw = t.orient === 'l' ? 480 : 320, bh = t.orient === 'l' ? 320 : 480
  return t.els.map((e) => ({ ...e, x: Math.round((e.x * cw) / bw), w: Math.round((e.w * cw) / bw), y: Math.round((e.y * ch) / bh), h: Math.round((e.h * ch) / bh) }))
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let line = ''
    for (const ch of para) {
      if (line && ctx.measureText(line + ch).width > maxWidth) { out.push(line); line = ch } else line += ch
    }
    out.push(line)
  }
  return out
}

function drawText(ctx: CanvasRenderingContext2D, e: TextEl, values: Values) {
  const txt = fill(e.text, values)
  requestFont(fontString(e, e.size), txt)
  ctx.save()
  ctx.letterSpacing = `${e.spacing ?? 0}px`
  let s = e.size, lines: string[], lh: number
  for (;;) { // 字級往下縮到放得進框內
    ctx.font = fontString(e, s)
    lh = Math.round(s * (e.lh ?? 1.2))
    lines = wrapLines(ctx, txt, e.w)
    if (lines.length * lh <= e.h || s <= 10) break
    s -= 2
  }
  ctx.beginPath(); ctx.rect(e.x, e.y, e.w, e.h); ctx.clip()
  ctx.textAlign = e.align
  ctx.textBaseline = 'middle'
  const x = e.align === 'left' ? e.x : e.align === 'right' ? e.x + e.w : e.x + e.w / 2
  const top = e.y + (e.h - lines.length * lh) / 2
  lines.forEach((l, i) => ctx.fillText(l, x, top + lh / 2 + i * lh))
  ctx.restore()
}

function drawQR(ctx: CanvasRenderingContext2D, e: CodeEl, values: Values) {
  const data = fill(e.data, values)
  if (!data) return
  try {
    const qr = qrcode(0, 'M')
    qr.addData(data); qr.make()
    const n = qr.getModuleCount(), size = Math.min(e.w, e.h), m = Math.max(1, Math.floor(size / (n + 2)))
    const off = Math.floor((size - m * n) / 2)
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(e.x + off + c * m, e.y + off + r * m, m, m)
  } catch { ctx.strokeRect(e.x, e.y, e.w, e.h) } // 內容太長塞不進 QR
}

function drawBar(ctx: CanvasRenderingContext2D, e: CodeEl, values: Values) {
  const fmt = e.fmt ?? 'CODE128'
  const data = fmt === 'CODE39' ? fill(e.data, values).toUpperCase() : fill(e.data, values) // CODE39 只有大寫
  if (!data) return
  try {
    const c = document.createElement('canvas'), o = { format: fmt, displayValue: false, margin: 0, height: 10 }
    JsBarcode(c, data, { ...o, width: 1 })
    JsBarcode(c, data, { ...o, width: Math.max(1, Math.floor(e.w / c.width)), height: e.h }) // 整數倍放大，線條才銳利
    ctx.imageSmoothingEnabled = false
    const w = Math.min(c.width, e.w)
    ctx.drawImage(c, e.x + Math.floor((e.w - w) / 2), e.y, w, e.h)
  } catch { ctx.strokeRect(e.x, e.y, e.w, e.h) } // 格式不支援的字元
}

// 預覽與列印共用這一個繪製程式，所以預覽看到的就是印出來的樣子
export function drawLabel(ctx: CanvasRenderingContext2D, els: El[], values: Values) {
  const { width, height } = ctx.canvas
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = ctx.strokeStyle = '#000'
  for (const e of els) {
    const rot = e.rot ?? 0, cx = e.x + e.w / 2, cy = e.y + e.h / 2
    if (rot) { ctx.save(); ctx.translate(cx, cy); ctx.rotate((rot * Math.PI) / 180); ctx.translate(-cx, -cy) }
    if (e.t === 'text') drawText(ctx, e, values)
    else if (e.t === 'qr') drawQR(ctx, e, values)
    else if (e.t === 'bar') drawBar(ctx, e, values)
    else if (e.t === 'img') {
      const m = monoCanvas(e)
      ctx.imageSmoothingEnabled = false // 已經是黑白點，平滑會在旋轉時糊成灰色
      if (m) ctx.drawImage(m, Math.round(e.x), Math.round(e.y), e.w, e.h)
      ctx.imageSmoothingEnabled = true
    }
    else if (e.t === 'path') {
      ctx.lineWidth = e.lw; ctx.lineCap = ctx.lineJoin = 'round'
      if (e.erase) ctx.strokeStyle = '#fff'
      ctx.beginPath()
      for (let j = 0; j < e.pts.length; j += 2) ctx.lineTo(e.x + e.pts[j] * e.w, e.y + e.pts[j + 1] * e.h)
      ctx.stroke()
      ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; ctx.strokeStyle = '#000'
    }
    else if (e.t === 'box') {
      if (e.fill) ctx.fillRect(e.x, e.y, e.w, e.h)
      else { ctx.lineWidth = e.lw; ctx.strokeRect(e.x + e.lw / 2, e.y + e.lw / 2, e.w - e.lw, e.h - e.lw) }
    }
    if (rot) ctx.restore()
  }
}

// RGBA → 1 bit 點陣：灰階 < 128 為黑點，1 byte = 8 點，高位在左；shift 讓內容整體上下移
export function toBits(rgba: Uint8ClampedArray, W: number, H: number, shift = 0): Raster {
  const rowBytes = W >> 3, data = new Uint8Array(rowBytes * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4
    if ((rgba[i] + rgba[i + 1] + rgba[i + 2]) / 3 < 128) data[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7)
  }
  const s = Math.min(Math.abs(shift), H) * rowBytes
  if (shift > 0) { data.copyWithin(s, 0, data.length - s); data.fill(0, 0, s) }
  else if (shift < 0) { data.copyWithin(0, s); data.fill(0, data.length - s) }
  return { data, rowBytes, H }
}

export function rasterize(els: El[], values: Values, s: Settings): Raster {
  const { cw, ch } = labelDots(s)
  const c = document.createElement('canvas')
  c.width = cw; c.height = ch
  drawLabel(c.getContext('2d')!, els, values)
  let src = c
  if (s.orient === 'l') { // 橫式：順時針轉 90°，紙往前走的方向是標籤長邊
    src = document.createElement('canvas')
    src.width = ch; src.height = cw
    const r = src.getContext('2d')!
    r.translate(src.width, 0); r.rotate(Math.PI / 2); r.drawImage(c, 0, 0)
  }
  const px = src.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, src.width, src.height).data
  return toBits(px, src.width, src.height, s.shift)
}

// 畫好的點（標籤座標）→ 線條元素：外框四周留半個線寬，水平或垂直線外框才不會是 0
export function toPath(pts: number[], lw: number): PathEl {
  const xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2 === 1)
  const pad = lw / 2
  const x = Math.min(...xs) - pad, y = Math.min(...ys) - pad
  const w = Math.max(...xs) + pad - x, h = Math.max(...ys) + pad - y
  return { t: 'path', x, y, w, h, lw, pts: pts.map((v, i) => (i % 2 === 0 ? (v - x) / w : (v - y) / h)) }
}
