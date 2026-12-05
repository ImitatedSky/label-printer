import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type Konva from 'konva'
import { ZoomIn, ZoomOut } from 'lucide-react'
import { Circle, Layer, Line, Rect, Stage as KonvaStage, Transformer } from 'react-konva'
import { fontFamily, onFontLoad } from '../label/fonts'
import { onImageLoad } from '../label/image'
import { drawLabel, toPath } from '../label/render'
import { snap } from '../label/snap'
import type { El, TextEl, Values } from '../label/types'

export type Patches = Record<number, Partial<El>>
export type Tool = 'select' | 'pen' | 'line' | 'eraser'
const DRAW_LW = 4 // 手繪與直線的線寬（點）

interface Props {
  els: El[]
  values: Values
  sel: number[]
  width: number // 標籤點數
  height: number
  redrawKey: number // 字型載入完要重畫一次
  onSelect: (sel: number[]) => void
  onBegin: () => void // 拖曳或變形開始，給復原紀錄用
  onChange: (patches: Patches) => void
  onValue: (key: string, value: string) => void // 雙擊只含一個欄位的文字時，改的是欄位內容
  tool: Tool
  eraseLw: number
  onDrawn: (el: El) => void
}

type Pt = { x: number; y: number }

const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const MIN_ZOOM = 0.5, MAX_ZOOM = 6

// 底層是 drawLabel 畫的預覽（＝列印結果），上面疊一層透明的 Konva 負責選取、拖曳、縮放、旋轉與對齊參考線
export function Stage({ els, values, sel, width, height, redrawKey, onSelect, onBegin, onChange, onValue, tool, eraseLw, onDrawn }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const tr = useRef<Konva.Transformer>(null)
  const nodes = useRef<(Konva.Rect | null)[]>([])
  const [box, setBox] = useState({ w: width, h: height })
  const [zoom, setZoom] = useState(1) // 1 = 符合寬度
  const [guides, setGuides] = useState<{ v?: number; h?: number }>({})
  const [marquee, setMarquee] = useState<{ a: Pt; b: Pt } | null>(null)
  const [imgTick, setImgTick] = useState(0)
  const [editing, setEditing] = useState(-1) // 正在畫布上改字的元素
  const [draft, setDraft] = useState<number[] | null>(null) // 畫到一半的線
  const [hover, setHover] = useState<Pt | null>(null) // 橡皮擦游標位置
  const anchor = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null)

  useEffect(() => onImageLoad(() => setImgTick((t) => t + 1)), [])
  useEffect(() => onFontLoad(() => setImgTick((t) => t + 1)), [])
  useEffect(() => {
    drawLabel(canvas.current!.getContext('2d')!, els, values)
  }, [els, values, width, height, redrawKey, imgTick])

  useEffect(() => {
    const el = scroller.current!
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const drawing = tool !== 'select'
  useEffect(() => {
    tr.current?.nodes(drawing ? [] : sel.map((i) => nodes.current[i]).filter((n): n is Konva.Rect => !!n))
    tr.current?.getLayer()?.batchDraw()
  }, [sel, els, drawing])

  const PAD = 32 // 標籤四周留白
  const fitW = Math.max(80, Math.min(box.w - PAD * 2, ((box.h - PAD - 72) * width) / height))
  const dispW = Math.round(fitW * zoom)
  const k = dispW / width

  // 縮放時讓游標（或畫面中心）底下那一點留在原處
  const zoomTo = (z: number, clientX?: number, clientY?: number) => {
    const r = scroller.current!.getBoundingClientRect(), l = wrap.current!.getBoundingClientRect()
    const cx = clientX ?? r.left + r.width / 2, cy = clientY ?? r.top + r.height / 2
    anchor.current = { x: (cx - l.left) / k, y: (cy - l.top) / k, cx, cy } // 標籤座標＋螢幕位置
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)))
  }
  useLayoutEffect(() => {
    const a = anchor.current, s = scroller.current!
    if (!a) return
    const l = wrap.current!.getBoundingClientRect()
    s.scrollLeft += l.left + a.x * k - a.cx
    s.scrollTop += l.top + a.y * k - a.cy
    anchor.current = null
  }, [k])

  // Ctrl＋滾輪縮放；React 的 onWheel 是被動監聽，擋不住瀏覽器自己的頁面縮放
  const zoomRef = useRef({ zoom, zoomTo })
  zoomRef.current = { zoom, zoomTo }
  useEffect(() => {
    const s = scroller.current!
    const onWheel = (ev: WheelEvent) => {
      if (!ev.ctrlKey && !ev.metaKey) return
      ev.preventDefault()
      const { zoom, zoomTo } = zoomRef.current
      zoomTo(zoom * (ev.deltaY < 0 ? 1.25 : 0.8), ev.clientX, ev.clientY)
    }
    s.addEventListener('wheel', onWheel, { passive: false })
    return () => s.removeEventListener('wheel', onWheel)
  }, [])

  const toLabel = (ev: PointerEvent): Pt => {
    const r = wrap.current!.getBoundingClientRect()
    return { x: (ev.clientX - r.left) / k, y: (ev.clientY - r.top) / k }
  }
  // 拖曳時游標可能跑出畫布，所以聽 window
  const track = (onMove: (p: Pt) => void, onUp: (p: Pt) => void) => {
    const move = (ev: PointerEvent) => onMove(toLabel(ev))
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      onUp(toLabel(ev))
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  // 多選時一起移動：以整組的外框做對齊吸附，只對齊沒被選到的元素
  const dragGroup = (start: Pt) => {
    const items = sel.map((i) => ({ i, x: els[i].x, y: els[i].y }))
    const x0 = Math.min(...sel.map((i) => els[i].x)), y0 = Math.min(...sel.map((i) => els[i].y))
    const bw = Math.max(...sel.map((i) => els[i].x + els[i].w)) - x0, bh = Math.max(...sel.map((i) => els[i].y + els[i].h)) - y0
    const others = els.filter((_, j) => !sel.includes(j))
    let begun = false
    track((p) => {
      if (!begun) { begun = true; onBegin() }
      const s = snap(-1, x0 + p.x - start.x, y0 + p.y - start.y, bw, bh, others, width, height)
      const dx = Math.round(s.x - x0), dy = Math.round(s.y - y0)
      setGuides({ v: s.v, h: s.h })
      onChange(Object.fromEntries(items.map((o) => [o.i, { x: o.x + dx, y: o.y + dy }])))
    }, () => setGuides({}))
  }

  // 空白處拖曳拉框選取；按住 Shift／Ctrl 會加到原本的選取
  const startMarquee = (a: Pt, add: boolean) => {
    setMarquee({ a, b: a })
    track((b) => setMarquee({ a, b }), (b) => {
      setMarquee(null)
      const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y)
      const hit = x1 - x0 < 3 && y1 - y0 < 3 ? [] // 只是點一下
        : els.flatMap((e, i) => (e.x < x1 && e.x + e.w > x0 && e.y < y1 && e.y + e.h > y0 ? [i] : []))
      onSelect(add ? [...new Set([...sel, ...hit])] : hit)
    })
  }

  const startEdit = (i: number) => {
    if (els[i].t !== 'text') return
    onSelect([i])
    onBegin()
    setEditing(i)
  }

  // 手繪：跟著游標記點（太近的點略過）；直線：起點到終點，按住 Shift 鎖 45° 的倍數
  const startDraw = (a: Pt) => {
    let pts = [a.x, a.y]
    setDraft(pts)
    track((p) => {
      if (tool !== 'line') {
        if (Math.hypot(p.x - pts[pts.length - 2], p.y - pts[pts.length - 1]) < 2) return
        pts = [...pts, p.x, p.y]
      } else {
        let { x, y } = p
        if (shift.current) {
          const ang = Math.round(Math.atan2(y - a.y, x - a.x) / (Math.PI / 4)) * (Math.PI / 4), len = Math.hypot(x - a.x, y - a.y)
          x = a.x + Math.cos(ang) * len; y = a.y + Math.sin(ang) * len
        }
        pts = [a.x, a.y, x, y]
      }
      setDraft(pts)
    }, () => {
      setDraft(null)
      const long = pts.length >= 4 && Math.hypot(pts[pts.length - 2] - a.x, pts[pts.length - 1] - a.y) > 2
      if (!long && pts.length <= 4 && tool !== 'eraser') return // 橡皮擦點一下也要擦掉一個點
      const round = pts.map((v) => Math.round(v * 10) / 10)
      onDrawn(tool === 'eraser' ? { ...toPath(round.length > 2 ? round : [...round, ...round], eraseLw), erase: true } : toPath(round, DRAW_LW))
    })
  }
  const shift = useRef(false)
  useEffect(() => {
    const on = (e: KeyboardEvent) => { shift.current = e.shiftKey }
    window.addEventListener('keydown', on); window.addEventListener('keyup', on)
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('keyup', on) }
  }, [])

  const single = sel.length === 1 ? els[sel[0]] : undefined
  const keepRatio = sel.length > 1 || single?.t === 'qr' || single?.t === 'img'
  const pct = Math.round(zoom * 100)

  return (
    <div className="stage-box">
      <div ref={scroller} className="stage-scroll">
        <div ref={wrap} id="stage" className={'stage' + (drawing ? ' drawing' : '') + (tool === 'eraser' ? ' erasing' : '')} style={{ width: dispW }}>
          <canvas ref={canvas} width={width} height={height} />
          <KonvaStage className="stage-overlay" width={dispW} height={(dispW * height) / width} scaleX={k} scaleY={k}
            onPointerMove={(ev) => { if (tool === 'eraser') setHover(toLabel(ev.evt)) }}
            onPointerLeave={() => setHover(null)}
            onPointerDown={(ev) => {
              if (drawing) return startDraw(toLabel(ev.evt))
              if (ev.target !== ev.target.getStage()) return
              const e = ev.evt
              startMarquee(toLabel(e), e.shiftKey || e.ctrlKey || e.metaKey)
            }}>
            <Layer>
              {els.map((e, i) => {
                const inGroup = sel.length > 1 && sel.includes(i)
                return (
                  <Rect
                    key={i}
                    ref={(n) => { nodes.current[i] = n }}
                    x={e.x + e.w / 2} y={e.y + e.h / 2} offsetX={e.w / 2} offsetY={e.h / 2}
                    width={e.w} height={e.h} rotation={e.rot ?? 0}
                    fill="rgba(0,0,0,0)"
                    listening={!drawing}
                    draggable={!inGroup} // 整組移動自己處理，不用 Konva 的拖曳
                    onPointerDown={(ev) => {
                      const pe = ev.evt
                      if (pe.shiftKey || pe.ctrlKey || pe.metaKey) {
                        ev.target.stopDrag()
                        onSelect(sel.includes(i) ? sel.filter((j) => j !== i) : [...sel, i])
                      } else if (inGroup) dragGroup(toLabel(pe))
                      else if (!sel.includes(i)) onSelect([i])
                    }}
                    onDragStart={onBegin}
                    onDragMove={(ev) => {
                      const n = ev.target
                      const s = snap(i, n.x() - e.w / 2, n.y() - e.h / 2, e.w, e.h, els, width, height)
                      n.position({ x: s.x + e.w / 2, y: s.y + e.h / 2 })
                      setGuides({ v: s.v, h: s.h })
                      onChange({ [i]: { x: Math.round(s.x), y: Math.round(s.y) } })
                    }}
                    onDragEnd={() => setGuides({})}
                    onDblClick={() => startEdit(i)}
                    onDblTap={() => startEdit(i)}
                    onTransformStart={(ev) => { if (ev.target === nodes.current[sel[0]]) onBegin() }}
                    onTransformEnd={(ev) => {
                      const n = ev.target
                      const w = Math.max(8, Math.round(n.width() * n.scaleX())), h = Math.max(8, Math.round(n.height() * n.scaleY()))
                      n.scale({ x: 1, y: 1 })
                      onChange({ [i]: { w, h, x: Math.round(n.x() - w / 2), y: Math.round(n.y() - h / 2), rot: Math.round(n.rotation()) } })
                    }}
                  />
                )
              })}
              {guides.v !== undefined && <Line points={[guides.v, 0, guides.v, height]} stroke="#2f6df6" strokeWidth={1 / k} dash={[4 / k, 4 / k]} listening={false} />}
              {guides.h !== undefined && <Line points={[0, guides.h, width, guides.h]} stroke="#2f6df6" strokeWidth={1 / k} dash={[4 / k, 4 / k]} listening={false} />}
              {draft && <Line points={draft} stroke={tool === 'eraser' ? '#fff' : '#000'} strokeWidth={tool === 'eraser' ? eraseLw : DRAW_LW} lineCap="round" lineJoin="round" listening={false} />}
              {tool === 'eraser' && hover && <Circle x={hover.x} y={hover.y} radius={eraseLw / 2} stroke="#2f6df6" strokeWidth={1.5 / k} listening={false} />}
              {marquee && (
                <Rect x={Math.min(marquee.a.x, marquee.b.x)} y={Math.min(marquee.a.y, marquee.b.y)}
                  width={Math.abs(marquee.b.x - marquee.a.x)} height={Math.abs(marquee.b.y - marquee.a.y)}
                  fill="rgba(47,109,246,0.1)" stroke="#2f6df6" strokeWidth={1 / k} listening={false} />
              )}
              <Transformer
                ref={tr}
                rotationSnaps={[0, 90, 180, 270]}
                rotationSnapTolerance={6}
                keepRatio={keepRatio}
                enabledAnchors={keepRatio ? CORNERS : undefined}
                flipEnabled={false}
                anchorSize={12}
                borderStroke="#2f6df6"
                anchorStroke="#2f6df6"
                boundBoxFunc={(oldBox, box) => (box.width < 8 || box.height < 8 ? oldBox : box)}
              />
            </Layer>
          </KonvaStage>
          {editing >= 0 && els[editing]?.t === 'text' && (
            <TextEditor e={els[editing] as TextEl} k={k} values={values}
              onText={(text) => onChange({ [editing]: { text } })} onValue={onValue} onDone={() => setEditing(-1)} />
          )}
        </div>
      </div>
      <div className="zoom">
        <button id="zoomOut" className="icon" aria-label="縮小" onClick={() => zoomTo(zoom * 0.8)} disabled={zoom <= MIN_ZOOM} title="縮小（Ctrl＋滾輪）"><ZoomOut size={18} /></button>
        <button id="zoomFit" onClick={() => zoomTo(1)} title="符合畫面">{pct}%</button>
        <button id="zoomIn" className="icon" aria-label="放大" onClick={() => zoomTo(zoom * 1.25)} disabled={zoom >= MAX_ZOOM} title="放大（Ctrl＋滾輪）"><ZoomIn size={18} /></button>
      </div>
    </div>
  )
}

// 蓋在文字元素上的輸入框，字型、大小、對齊跟畫布一致；Esc 或點別處結束
function TextEditor({ e, k, values, onText, onValue, onDone }: {
  e: TextEl; k: number; values: Values; onText: (t: string) => void; onValue: (key: string, v: string) => void; onDone: () => void
}) {
  const field = /^\{([^{}]+)\}$/.exec(e.text)?.[1] // 整段只是一個欄位，例如 {姓名}
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [])
  return (
    <textarea ref={ref} id="inlineText" className="inline-text" value={field ? values[field] ?? '' : e.text}
      onChange={(ev) => (field ? onValue(field, ev.target.value) : onText(ev.target.value))}
      onBlur={onDone}
      onKeyDown={(ev) => { if (ev.key === 'Escape') { ev.preventDefault(); onDone() } }}
      style={{
        left: e.x * k, top: e.y * k, width: e.w * k, height: e.h * k,
        transform: e.rot ? `rotate(${e.rot}deg)` : undefined,
        font: `${e.italic ? 'italic ' : ''}${e.bold ? 'bold ' : ''}${e.size * k}px ${fontFamily(e.font)}`,
        letterSpacing: (e.spacing ?? 0) * k, lineHeight: e.lh ?? 1.2, textAlign: e.align,
      }} />
  )
}
