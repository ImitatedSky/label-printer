// 列印指令：點陣圖封包與控制指令，用真機連印驗證過。
import { lzo1xCompress } from 'lzo1x'

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0))

export const CMD = {
  align: (n: number) => [0x1b, 0x61, n],
  density: (n: number) => [0x1d, ...ascii('setc'), n],
  findLabel: (n: number) => [0x1d, 0x66, n & 255, n >> 8],
  feed: (n: number) => [0x1b, 0x1b, 0x01, n & 255, n >> 8],
  formFeed: [0x0c],
  learn: [0x1d, ...ascii('setL'), 0x00],
}

// 印表機緩衝區很小，整張圖一次送會掉資料或斷線。每包 1000 bytes 原始點陣（40 bytes 寬＝25 行）。
export const PACKET_RAW_BYTES = 1000

export type Bytes = Uint8Array<ArrayBuffer>

export interface Raster {
  data: Bytes // 1 bit 一點，高位在左，1 = 黑
  rowBytes: number
  H: number
}

export type Ending = 'gap' | 'cont' | 'ff'

export interface JobOptions {
  align: number
  density: number
  ending: Ending
  feed: number
}

// 封包：GS v 0 '0' + 每行位元組(2) + 行數(2) + 壓縮長度(4) + LZO1X 壓縮點陣
export function packBand(raw: Bytes, rowBytes: number, rows: number): Bytes {
  const z = lzo1xCompress(raw)
  const n = z.length
  const head = [0x1d, 0x76, 0x30, 0x30, rowBytes & 255, rowBytes >> 8, rows & 255, rows >> 8,
    n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]
  const out = new Uint8Array(head.length + n)
  out.set(head)
  out.set(z, head.length)
  return out
}

// 回傳要依序送出的封包：開頭設定、每一條點陣、結尾
export function buildJob({ data, rowBytes, H }: Raster, o: JobOptions): Bytes[] {
  const start = CMD.align(o.align)
  if (o.density) start.push(...CMD.density(o.density))
  const packets = [Uint8Array.from(start)]
  const rowsPer = Math.max(1, Math.floor(PACKET_RAW_BYTES / rowBytes))
  for (let y = 0; y < H; y += rowsPer) {
    const rows = Math.min(rowsPer, H - y)
    packets.push(packBand(data.subarray(y * rowBytes, (y + rows) * rowBytes), rowBytes, rows))
  }
  // 標籤紙印完只送「找下一張標籤」；連續紙才補送紙。兩個一起送會讓下一張越印越偏
  const tail = o.ending === 'cont' ? CMD.feed(o.feed || 90) : o.ending === 'ff' ? CMD.formFeed : CMD.findLabel(960)
  packets.push(Uint8Array.from(tail))
  return packets
}
