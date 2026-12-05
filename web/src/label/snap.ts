import type { El } from './types'

const TOLERANCE = 6 // 點，約 0.75mm

export interface Snapped { x: number; y: number; v?: number; h?: number } // v/h：要畫參考線的位置

// 拖曳中的方框（左上 x,y、寬高 w,h）吸附到標籤邊緣與中線、其他元素的邊與中心
export function snap(i: number, x: number, y: number, w: number, h: number, els: El[], W: number, H: number): Snapped {
  const xs = [0, W / 2, W], ys = [0, H / 2, H]
  els.forEach((o, j) => {
    if (j === i) return
    xs.push(o.x, o.x + o.w / 2, o.x + o.w)
    ys.push(o.y, o.y + o.h / 2, o.y + o.h)
  })
  const nearest = (edges: number[], targets: number[]) => {
    let best: { d: number; t: number } | undefined
    for (const t of targets) for (const e of edges) {
      const d = t - e
      if (Math.abs(d) <= TOLERANCE && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, t }
    }
    return best
  }
  const sx = nearest([x, x + w / 2, x + w], xs), sy = nearest([y, y + h / 2, y + h], ys)
  return { x: x + (sx?.d ?? 0), y: y + (sy?.d ?? 0), v: sx?.t, h: sy?.t }
}
