import type { Ending } from '../printer/protocol'

export type Align = 'left' | 'center' | 'right'
export type Orient = 'p' | 'l'

interface Box { x: number; y: number; w: number; h: number; rot?: number } // rot：繞中心旋轉的角度，舊資料沒有就是 0
// font：字型 id（見 fonts.ts）；spacing：字距（點）；lh：行高倍數。舊資料沒有這些欄位就用預設
export type TextEl = Box & { t: 'text'; text: string; size: number; bold: boolean; align: Align; font?: string; italic?: boolean; spacing?: number; lh?: number }
// fmt：條碼格式，沒有就是 CODE128；手機載具規定用 CODE39
export type CodeEl = Box & { t: 'qr' | 'bar'; data: string; fmt?: 'CODE128' | 'CODE39' }
export type ShapeEl = Box & { t: 'box'; lw: number; fill: boolean }
export type ImgEl = Box & { t: 'img'; src: string; mode: 'dither' | 'threshold'; level: number } // src：縮小後的 PNG data URL
// 手繪與直線：pts 是 [x0,y0,x1,y1,…]，以外框為 0～1 的比例存，縮放外框時線條跟著變形
// erase：橡皮擦畫的白線，蓋掉底下的內容
export type PathEl = Box & { t: 'path'; pts: number[]; lw: number; erase?: boolean }
export type El = TextEl | CodeEl | ShapeEl | ImgEl | PathEl

export type Values = Record<string, string>

export interface Template {
  name: string
  orient: Orient
  vals: Values
  els: El[]
  group?: string // 範本圖庫的分類
  custom?: boolean
}

export interface Settings {
  w: number // 紙寬 mm
  h: number // 紙高 mm
  orient: Orient
  align: number
  density: number
  ending: Ending
  feed: number
  shift: number // 上下偏移（點），正數往尾端
}

export const DEFAULT_SETTINGS: Settings = { w: 40, h: 60, orient: 'p', align: 0, density: 0, ending: 'gap', feed: 90, shift: 0 }
