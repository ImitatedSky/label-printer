import salmon from '../assets/salmon.jpg'
import type { Align, CodeEl, El, ImgEl, ShapeEl, Template, TextEl } from './types'

type TextOpts = { size?: number; bold?: boolean; align?: Align; font?: string; italic?: boolean; spacing?: number; lh?: number }

// 座標以直式 320×480 點（40×60mm）為基準，橫式為 480×320
export const T = (x: number, y: number, w: number, h: number, text: string, o: TextOpts = {}): TextEl => ({
  t: 'text', x, y, w, h, text, size: o.size ?? 40, bold: !!o.bold, align: o.align ?? 'left',
  ...(o.font && { font: o.font }), ...(o.italic && { italic: true }), ...(o.spacing && { spacing: o.spacing }), ...(o.lh && { lh: o.lh }),
})
export const Q = (x: number, y: number, s: number, data: string): CodeEl => ({ t: 'qr', x, y, w: s, h: s, data })
export const B = (x: number, y: number, w: number, h: number, data: string): CodeEl => ({ t: 'bar', x, y, w, h, data })
export const R = (x: number, y: number, w: number, h: number, lw = 3): ShapeEl => ({ t: 'box', x, y, w, h, lw, fill: false })
const L = (x: number, y: number, w: number, h: number): ShapeEl => ({ t: 'box', x, y, w, h, lw: 0, fill: true })
const SALMON = (x: number, y: number, w: number, h: number, rot = 0): ImgEl =>
  ({ t: 'img', x, y, w, h, src: salmon, mode: 'dither', level: 128, ...(rot && { rot }) })
const C = 'center' as const

// 每 10mm 一格的刻度，印出來看標籤邊界和內容差幾 mm
function ruler(): El[] {
  const els: El[] = [R(0, 0, 320, 480, 4), T(0, 14, 320, 44, '▲ 上', { size: 32, bold: true, align: C }),
    T(0, 420, 320, 44, '下 ▼', { size: 32, bold: true, align: C })]
  for (let i = 1; i <= 5; i++) els.push(L(0, i * 80 - 1, 60, 3), L(260, i * 80 - 1, 60, 3), T(70, i * 80 - 16, 60, 32, `${i * 10}`, { size: 22 }))
  return els
}

function asset(): El[] {
  const els: El[] = [T(0, 6, 320, 40, '{公司}', { size: 30, bold: true, align: C }),
    R(12, 52, 296, 380), T(12, 52, 296, 56, '固定資產標籤', { size: 34, bold: true, align: C })]
  ;['資產名稱', '規格型號', '資產編號', '使用部門', '使用日期'].forEach((k, i) => {
    const y = 108 + 64 * i
    els.push(L(12, y, 296, 3), T(20, y + 4, 100, 56, k, { size: 26 }), T(130, y + 4, 174, 56, `{${k}}`, { size: 26 }))
  })
  els.push(L(122, 108, 3, 324), T(0, 440, 320, 32, '請愛護公司財產', { size: 22, align: C }))
  return els
}

const PHOTO = '照片', LIFE = '生活', DOC = '文件與連結', TOOL = '工具'

// 待辦：左邊方框打勾，右邊細線寫字
function todo(): El[] {
  const els: El[] = [T(24, 22, 180, 60, 'To do', { font: 'caveat', size: 54, bold: true }),
    T(176, 34, 120, 40, '{今天}', { size: 22, align: 'right' }), L(24, 88, 272, 3)]
  for (let i = 0; i < 6; i++) { const y = 108 + i * 60; els.push(R(24, y + 8, 28, 28, 3), L(66, y + 42, 230, 1)) }
  return els
}

export const BUILTIN: Template[] = [
  // 照片 4:3，轉 90° 後剛好橫向填滿 40mm 寬，上下留白
  { name: 'Salmon', group: PHOTO, orient: 'p', vals: {}, els: [SALMON(-53, 80, 426, 320, 90)] },

  { name: '待辦清單', group: LIFE, orient: 'p', vals: {}, els: todo() },
  { name: '調味罐', group: LIFE, orient: 'p', vals: { 品名: '鹽', 英文: 'SALT' }, els: [
    T(0, 120, 320, 170, '{品名}', { size: 120, bold: true, font: 'serif', align: C }),
    L(136, 304, 48, 3), T(0, 322, 320, 44, '{英文}', { size: 26, spacing: 8, align: C })] },
  { name: '名牌', group: LIFE, orient: 'p', vals: { 姓名: '王小明', 單位: '行銷部' }, els: [
    T(0, 40, 320, 50, 'HELLO', { size: 40, bold: true, spacing: 12, align: C }),
    T(0, 92, 320, 44, 'my name is', { font: 'caveat', size: 36, align: C }),
    L(24, 150, 272, 3), T(10, 166, 300, 170, '{姓名}', { size: 108, bold: true, align: C }),
    L(24, 350, 272, 3), T(10, 368, 300, 64, '{單位}', { size: 32, align: C })] },

  { name: '文件分類（橫式）', group: DOC, orient: 'l', vals: { 年份: '2026', 編號: 'No.01', 類別: '發票收據', 說明: '1–12 月' }, els: [
    T(24, 22, 200, 40, '{年份}', { size: 28, bold: true }), T(256, 22, 200, 40, '{編號}', { size: 28, align: 'right' }),
    L(24, 72, 432, 4), T(24, 92, 432, 150, '{類別}', { size: 100, bold: true }),
    T(24, 252, 432, 48, '{說明}', { size: 28 })] },
  { name: 'QR 連結', group: DOC, orient: 'p', vals: { 網址: 'https://example.com', 標題: '掃我', 說明: '產品說明與保固' }, els: [
    Q(30, 20, 260, '{網址}'), T(10, 300, 300, 60, '{標題}', { size: 40, bold: true, align: C }),
    T(10, 370, 300, 90, '{說明}', { size: 26, align: C })] },
  { name: 'WiFi', group: DOC, orient: 'p', vals: { 名稱: 'MyWiFi', 密碼: '12345678' }, els: [
    T(10, 16, 300, 60, 'WiFi', { size: 48, bold: true, align: C }),
    Q(30, 90, 260, 'WIFI:T:WPA;S:{名稱};P:{密碼};;'),
    T(10, 365, 300, 50, '{名稱}', { size: 36, bold: true, align: C }),
    T(10, 415, 300, 50, '密碼 {密碼}', { size: 26, align: C })] },
  { name: '固定資產', group: DOC, orient: 'p', vals: { 公司: 'XX公司' }, els: asset() },
  // 橫式比較寬，每條線粗 3 點，結帳掃描比較好讀
  { name: '手機載具（橫式）', group: DOC, orient: 'l', vals: { 載具: '/ABC1234' }, els: [
    T(24, 18, 432, 50, '手機條碼', { size: 32, bold: true, align: C }),
    { ...B(16, 84, 448, 150, '{載具}'), fmt: 'CODE39' },
    T(24, 246, 432, 56, '{載具}', { size: 40, bold: true, spacing: 6, align: C })] },

  { name: '空白', group: TOOL, orient: 'p', vals: {}, els: [] },
  { name: '對位測試', group: TOOL, orient: 'p', vals: {}, els: ruler() },
]

// 標籤紙常見尺寸（寬不超過印頭的 48mm）
export const PAPER_SIZES: [number, number][] = [[40, 30], [40, 40], [40, 50], [40, 60], [40, 80], [30, 20], [30, 40], [48, 30], [48, 50], [48, 70]]
