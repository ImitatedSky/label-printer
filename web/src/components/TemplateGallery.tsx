import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { onFontLoad } from '../label/fonts'
import { onImageLoad } from '../label/image'
import { drawLabel, fitTemplate, labelDots } from '../label/render'
import type { Settings, Template } from '../label/types'

// 用同一個繪製程式畫縮圖，看到的就是套用後的樣子
function Thumb({ t, s }: { t: Template; s: Settings }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => onImageLoad(() => setTick((n) => n + 1)), [])
  useEffect(() => onFontLoad(() => setTick((n) => n + 1)), [])
  const { cw, ch } = labelDots({ ...s, orient: t.orient })
  useEffect(() => {
    drawLabel(ref.current!.getContext('2d')!, fitTemplate(t, s), t.vals)
  }, [t, s, tick])
  return <canvas ref={ref} width={cw} height={ch} />
}

export function TemplateGallery({ templates, current, settings, onPick, onDelete, onClose }: {
  templates: Template[]; current: string; settings: Settings
  onPick: (t: Template) => void; onDelete: (name: string) => void; onClose: () => void
}) {
  const groups = [...new Set(templates.map((t) => (t.custom ? '我的範本' : t.group ?? '其他')))]
  return (
    <div className="gallery" role="dialog" aria-label="範本">
      <div className="section-head">
        <h2>範本</h2>
        <button className="icon" onClick={onClose} aria-label="關閉"><X size={18} /></button>
      </div>
      {groups.map((g) => (
        <section key={g}>
          <h3>{g}</h3>
          <div className="thumbs">
            {templates.filter((t) => (t.custom ? '我的範本' : t.group ?? '其他') === g).map((t) => (
              <div key={(t.custom ? '★' : '') + t.name} className={'thumb' + (t.name === current ? ' on' : '')}>
                <button data-tpl={t.name} onClick={() => onPick(t)} title={t.name}>
                  <Thumb t={t} s={settings} />
                  <span>{t.name}</span>
                </button>
                {t.custom && <button className="icon thumb-del" onClick={() => onDelete(t.name)} aria-label={`刪除 ${t.name}`}><X size={14} /></button>}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
