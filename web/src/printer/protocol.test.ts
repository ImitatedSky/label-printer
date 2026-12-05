import { describe, expect, it } from 'vitest'
import { lzo1xDecompress } from 'lzo1x'
import { buildJob, packBand } from './protocol'

const hex = (a: Uint8Array) => [...a].map((b) => b.toString(16).padStart(2, '0')).join(' ')

// 40 bytes × 480 行，畫一點東西，避免全白壓縮得太乾淨
function sampleRaster() {
  const rowBytes = 40, H = 480, data = new Uint8Array(rowBytes * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < rowBytes; x++) if ((x * 7 + y * 3) % 11 === 0) data[y * rowBytes + x] = 0xa5
  return { data, rowBytes, H }
}

function unpack(packets: Uint8Array[]) {
  const rows: number[] = []
  const raw: number[] = []
  for (const p of packets.slice(1, -1)) {
    expect(hex(p.subarray(0, 4))).toBe('1d 76 30 30')
    const rowBytes = p[4] | (p[5] << 8), h = p[6] | (p[7] << 8)
    const n = p[8] | (p[9] << 8) | (p[10] << 16) | (p[11] << 24)
    expect(p.length).toBe(12 + n)
    const out = lzo1xDecompress(p.subarray(12), rowBytes * h)
    rows.push(h)
    raw.push(...out)
  }
  return { rows, raw: Uint8Array.from(raw) }
}

describe('buildJob', () => {
  it('40×480 標籤紙：靠左、20 包每包 25 行、結尾找下一張標籤', () => {
    const r = sampleRaster()
    const packets = buildJob(r, { align: 0, density: 0, ending: 'gap', feed: 90 })
    expect(hex(packets[0])).toBe('1b 61 00')
    expect(hex(packets.at(-1)!)).toBe('1d 66 c0 03')
    const { rows, raw } = unpack(packets)
    expect(rows).toEqual(Array(19).fill(25).concat(5))
    expect(raw).toEqual(r.data)
  })

  it('濃度與其他結尾模式', () => {
    const r = sampleRaster()
    expect(hex(buildJob(r, { align: 1, density: 55, ending: 'gap', feed: 0 })[0])).toBe('1b 61 01 1d 73 65 74 63 37')
    expect(hex(buildJob(r, { align: 0, density: 0, ending: 'cont', feed: 90 }).at(-1)!)).toBe('1b 1b 01 5a 00')
    expect(hex(buildJob(r, { align: 0, density: 0, ending: 'ff', feed: 90 }).at(-1)!)).toBe('0c')
  })

  it('packBand 標頭的長度欄位等於壓縮資料長度', () => {
    const p = packBand(new Uint8Array(1000), 40, 25)
    expect(p[8] | (p[9] << 8)).toBe(p.length - 12)
  })
})
