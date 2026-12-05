import { useEffect, useState, type ReactNode } from 'react'
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Italic, LayoutTemplate,
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical,
  ArrowDown, ArrowUp, BringToFront, Copy, Save, SendToBack, Trash2,
} from 'lucide-react'
import type { Ending } from '../printer/protocol'
import type { Align, El, Settings, TextEl, Values } from '../label/types'
import { FONTS } from '../label/fonts'
import { PAPER_SIZES } from '../label/templates'
import { Field } from './Field'

// 上方工具列：目前範本（點開圖庫）、另存
export function TemplateButton({ name, onOpen, onSave }: { name: string; onOpen: () => void; onSave: () => void }) {
  return (
    <div className="tpl">
      <button id="tpl" className="tpl-name" onClick={onOpen} title="選擇範本"><LayoutTemplate size={18} /><span>{name}</span></button>
      <button id="tplSave" className="icon" onClick={onSave} title="另存範本" aria-label="另存範本"><Save size={18} /></button>
    </div>
  )
}

// 上方工具列：標籤紙尺寸（常見尺寸＋自訂）
export function PaperPicker({ s, onChange, onCustom }: { s: Settings; onChange: (w: number, h: number) => void; onCustom: () => void }) {
  const cur = `${s.w}x${s.h}`
  const known = PAPER_SIZES.some(([w, h]) => `${w}x${h}` === cur)
  return (
    <select id="paper" className="paper" aria-label="標籤紙尺寸" title="標籤紙尺寸" value={known ? cur : 'custom'}
      onChange={(e) => {
        if (e.target.value === 'custom') return onCustom()
        const [w, h] = e.target.value.split('x').map(Number)
        onChange(w, h)
      }}>
      {PAPER_SIZES.map(([w, h]) => <option key={`${w}x${h}`} value={`${w}x${h}`}>{w} × {h} mm</option>)}
      <option value="custom">{known ? '自訂…' : `自訂 ${s.w} × ${s.h} mm`}</option>
    </select>
  )
}

// 打字時不要每個鍵都套用（尺寸會跟著縮放內容），按 Enter 或離開欄位才套用
export function NumberInput({ id, value, min, max, step, onCommit, label }: {
  id?: string; value: number; min: number; max: number; step?: number; onCommit: (v: number) => void; label: string
}) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = () => {
    const v = Math.min(max, Math.max(min, +text || value))
    setText(String(v))
    if (v !== value) onCommit(v)
  }
  return <input id={id} type="number" min={min} max={max} step={step} value={text} aria-label={label}
    onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit() }} />
}

export function Section({ title, children, extra }: { title: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <section className="section">
      <div className="section-head"><h2>{title}</h2>{extra}</div>
      {children}
    </section>
  )
}

export function FieldsPanel({ names, values, onChange }: { names: string[]; values: Values; onChange: (k: string, v: string) => void }) {
  return (
    <div id="fields" className="fields">
      {names.map((k) => (
        <Field key={k} label={k}><input type="text" value={values[k] ?? ''} onChange={(e) => onChange(k, e.target.value)} /></Field>
      ))}
    </div>
  )
}

export type AlignTo = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'
export type Arrange = 'top' | 'up' | 'down' | 'bottom'

const IconBtn = ({ id, title, onClick, disabled, danger, children }: {
  id?: string; title: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: ReactNode
}) => (
  <button id={id} className={'icon' + (danger ? ' danger' : '')} title={title} aria-label={title} disabled={disabled} onClick={onClick}>{children}</button>
)

// 選取的元素：動作列（複製、圖層、刪除）、對齊、屬性
export function SelectionPanel({ count, single, onDuplicate, onDelete, onArrange, onAlign, children }: {
  count: number; single: boolean; onDuplicate: () => void; onDelete: () => void
  onArrange: (to: Arrange) => void; onAlign: (to: AlignTo) => void; children: ReactNode
}) {
  return (
    <>
      <Section title={single ? '元素' : `已選 ${count} 個`} extra={
        <div className="icons">
          <IconBtn id="dup" title="複製 Ctrl+D" onClick={onDuplicate}><Copy size={18} /></IconBtn>
          <IconBtn id="elDel" title="刪除 Delete" danger onClick={onDelete}><Trash2 size={18} /></IconBtn>
        </div>}>
        <div className="icons">
          <IconBtn title={single ? '靠左（標籤）' : '靠左對齊'} onClick={() => onAlign('left')}><AlignStartVertical size={18} /></IconBtn>
          <IconBtn id="alignHC" title={single ? '水平置中（標籤）' : '水平置中'} onClick={() => onAlign('hcenter')}><AlignCenterVertical size={18} /></IconBtn>
          <IconBtn title={single ? '靠右（標籤）' : '靠右對齊'} onClick={() => onAlign('right')}><AlignEndVertical size={18} /></IconBtn>
          <span className="sep" />
          <IconBtn title={single ? '靠上（標籤）' : '靠上對齊'} onClick={() => onAlign('top')}><AlignStartHorizontal size={18} /></IconBtn>
          <IconBtn id="alignVC" title={single ? '垂直置中（標籤）' : '垂直置中'} onClick={() => onAlign('vcenter')}><AlignCenterHorizontal size={18} /></IconBtn>
          <IconBtn title={single ? '靠下（標籤）' : '靠下對齊'} onClick={() => onAlign('bottom')}><AlignEndHorizontal size={18} /></IconBtn>
        </div>
        {single && (
          <div className="icons">
            <IconBtn id="toTop" title="置頂" onClick={() => onArrange('top')}><BringToFront size={18} /></IconBtn>
            <IconBtn id="up" title="上移一層" onClick={() => onArrange('up')}><ArrowUp size={18} /></IconBtn>
            <IconBtn id="down" title="下移一層" onClick={() => onArrange('down')}><ArrowDown size={18} /></IconBtn>
            <IconBtn id="toBottom" title="置底" onClick={() => onArrange('bottom')}><SendToBack size={18} /></IconBtn>
          </div>
        )}
      </Section>
      {children}
    </>
  )
}

export function PropsPanel({ el, onChange }: { el?: El; onChange: (patch: Partial<El>) => void }) {
  if (!el) return null
  return (
    <Section title="屬性">
      <div id="props" className="fields">
        {el.t === 'text' && <TextProps el={el} onChange={onChange} />}
        {(el.t === 'qr' || el.t === 'bar') &&
          <Field label="內容"><input type="text" value={el.data} onChange={(e) => onChange({ data: e.target.value })} /></Field>}
        {el.t === 'bar' &&
          <Field label="格式">
            <select id="barFmt" value={el.fmt ?? 'CODE128'} onChange={(e) => onChange({ fmt: e.target.value as 'CODE128' | 'CODE39' })}>
              <option value="CODE128">Code 128（一般）</option><option value="CODE39">Code 39（手機載具）</option>
            </select>
          </Field>}
        {el.t === 'path' &&
          <Field label="線寬"><input id="pathLw" type="number" min={1} max={40} value={el.lw} onChange={(e) => onChange({ lw: +e.target.value })} /></Field>}
        {el.t === 'box' && <>
          <Field label="線寬"><input type="number" min={1} max={40} value={el.lw} onChange={(e) => onChange({ lw: +e.target.value })} /></Field>
          <Field label="實心"><input type="checkbox" checked={el.fill} onChange={(e) => onChange({ fill: e.target.checked })} /></Field>
        </>}
        {el.t === 'img' && <>
          <Field label="黑白">
            <select id="imgMode" value={el.mode} onChange={(e) => onChange({ mode: e.target.value as 'dither' | 'threshold' })}>
              <option value="dither">照片（點狀漸層）</option><option value="threshold">圖示（純黑白）</option>
            </select>
          </Field>
          <Field label="深淺"><input id="imgLevel" type="range" min={40} max={220} value={el.level} onChange={(e) => onChange({ level: +e.target.value })} /></Field>
        </>}
        <Field label="旋轉"><input id="rot" type="number" min={-360} max={360} step={1} value={el.rot ?? 0} onChange={(e) => onChange({ rot: +e.target.value })} /></Field>
      </div>
    </Section>
  )
}

type SettingsProps = { s: Settings; onChange: (patch: Partial<Settings>) => void }

// 標籤尺寸與方向（版面相關）：右側面板和列印視窗都會用
export function LabelSize({ s, onChange }: SettingsProps) {
  return (
    <div className="fields">
        <Field label="尺寸 mm">
          <div className="size">
            <NumberInput id="sW" label="紙寬" min={10} max={48} step={0.5} value={s.w} onCommit={(w) => onChange({ w })} />
            <span>×</span>
            <NumberInput id="sH" label="紙高" min={10} max={200} step={0.5} value={s.h} onCommit={(h) => onChange({ h })} />
          </div>
        </Field>
        <Field label="方向">
          <div id="sO" className="seg" role="radiogroup">
            {([['p', '直式'], ['l', '橫式']] as const).map(([v, t]) => (
              <button key={v} role="radio" aria-checked={s.orient === v} className={s.orient === v ? 'on' : ''} onClick={() => onChange({ orient: v })}>{t}</button>
            ))}
          </div>
        </Field>
    </div>
  )
}

// 只跟列印有關的設定：濃度與進階
export function PrintSettings({ s, onChange }: SettingsProps) {
  const num = (k: keyof Settings) => (e: { target: { value: string } }) => onChange({ [k]: +e.target.value })
  return (
    <>
      <div className="fields">
        <Field label="濃度">
          <select id="sD" value={s.density} onChange={num('density')}>
            <option value={0}>不變更</option><option value={35}>1 淡</option><option value={55}>2</option><option value={75}>3</option><option value={95}>4 濃</option>
          </select>
        </Field>
      </div>
      <details>
        <summary>進階</summary>
        <div className="fields">
          <Field label="水平對齊">
            <select id="sA" value={s.align} onChange={num('align')}>
              <option value={0}>靠左</option><option value={1}>置中</option><option value={2}>靠右</option>
            </select>
          </Field>
          <Field label="結尾">
            <select id="sE" value={s.ending} onChange={(e) => onChange({ ending: e.target.value as Ending })}>
              <option value="gap">標籤紙：找下一張</option>
              <option value="cont">連續紙：補送紙</option>
              <option value="ff">換頁 0x0C</option>
            </select>
          </Field>
          <Field label="補送 點"><input id="sF" type="number" min={0} max={500} step={10} value={s.feed} onChange={num('feed')} /></Field>
          <Field label="上下偏移"><input id="sY" type="number" min={-200} max={200} step={4} value={s.shift} onChange={num('shift')}
            title="正數往下移，8 點約 1mm" /></Field>
        </div>
      </details>
    </>
  )
}

// 文字排版：仿 Figma／Canva 的字型、大小、粗斜體、對齊、字距、行高
function TextProps({ el, onChange }: { el: TextEl; onChange: (patch: Partial<El>) => void }) {
  const aligns: [Align, ReactNode, string][] = [['left', <AlignLeft size={16} />, '靠左'], ['center', <AlignCenter size={16} />, '置中'], ['right', <AlignRight size={16} />, '靠右']]
  return <>
    <Field label="文字"><textarea id="txt" value={el.text} onChange={(e) => onChange({ text: e.target.value })} /></Field>
    <Field label="字型">
      <select id="font" value={el.font ?? 'jhenghei'} onChange={(e) => onChange({ font: e.target.value })}>
        {FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
      </select>
    </Field>
    <Field label="大小">
      <div className="type-row">
        <input id="size" type="number" min={10} max={300} value={el.size} title="字體大小（點，放不下會自動縮小）" onChange={(e) => onChange({ size: +e.target.value })} />
        <button id="bold" className={'icon toggle' + (el.bold ? ' on' : '')} aria-pressed={el.bold} title="粗體" onClick={() => onChange({ bold: !el.bold })}><Bold size={16} /></button>
        <button id="italic" className={'icon toggle' + (el.italic ? ' on' : '')} aria-pressed={!!el.italic} title="斜體" onClick={() => onChange({ italic: !el.italic })}><Italic size={16} /></button>
      </div>
    </Field>
    <Field label="對齊">
      <div id="talign" className="seg" role="radiogroup">
        {aligns.map(([v, icon, t]) => (
          <button key={v} role="radio" aria-checked={el.align === v} aria-label={t} title={t} className={el.align === v ? 'on' : ''} onClick={() => onChange({ align: v })}>{icon}</button>
        ))}
      </div>
    </Field>
    <Field label="字距"><input id="spacing" type="number" min={-10} max={60} value={el.spacing ?? 0} onChange={(e) => onChange({ spacing: +e.target.value })} /></Field>
    <Field label="行高"><input id="lh" type="number" min={0.8} max={3} step={0.1} value={el.lh ?? 1.2} onChange={(e) => onChange({ lh: +e.target.value })} /></Field>
  </>
}
