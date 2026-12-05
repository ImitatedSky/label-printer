import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Barcode, Eraser, Image as ImageIcon, LayoutTemplate, Minus, Pencil, QrCode, Redo2, Square, Tag, Type, Undo2 } from 'lucide-react'
import { FieldsPanel, LabelSize, PaperPicker, PropsPanel, Section, SelectionPanel, TemplateButton, type AlignTo } from './components/Panels'
import { Field } from './components/Field'
import { PrintDialog } from './components/PrintDialog'
import { PrintControls, Status, usePrinter } from './components/PrinterBar'
import { Stage, type Patches, type Tool } from './components/Stage'
import { TemplateGallery } from './components/TemplateGallery'
import { fontString, loadFonts } from './label/fonts'
import { preloadImages, readImageFile } from './label/image'
import { fieldNames, fitTemplate, labelDots, rasterize } from './label/render'
import { B, BUILTIN, Q, R, T } from './label/templates'
import { DEFAULT_SETTINGS, type El, type Orient, type Settings, type Template, type Values } from './label/types'
import { buildJob } from './printer/protocol'
import { load, save } from './store'

// localStorage 鍵名沿用舊版單檔網頁，另存的範本與上次內容會接著用
type Last = { els: El[]; values: Values; orient: Orient }
type Doc = { els: El[]; values: Values }

function initial() {
  const last = load<Last | null>('label.last', null)
  const settings: Settings = { ...DEFAULT_SETTINGS, ...load<Partial<Settings>>('label.settings', {}), ...(last ? { orient: last.orient } : {}) }
  const doc: Doc = last?.els ? { els: last.els, values: last.values ?? {} } : { els: fitTemplate(BUILTIN[0], settings), values: { ...BUILTIN[0].vals } }
  return { settings, doc }
}

const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)

export default function App() {
  const [init] = useState(initial)
  const [settings, setSettings] = useState(init.settings)
  const [doc, setDoc] = useState(init.doc)
  const [custom, setCustom] = useState<Template[]>(() => load('label.custom', []))
  const [tplName, setTplName] = useState(BUILTIN[0].name)
  const [sel, setSel] = useState<number[]>([])
  const [fontsTick, setFontsTick] = useState(0)
  const [gallery, setGallery] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [tool, setTool] = useState<Tool>('select')
  const [eraseLw, setEraseLw] = useState(16)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => save('label.settings', settings), [settings])
  useEffect(() => save('label.custom', custom), [custom])
  useEffect(() => save('label.last', { ...doc, orient: settings.orient }), [doc, settings.orient])
  useEffect(() => { document.fonts?.ready.then(() => setFontsTick((t) => t + 1)) }, [])

  // 復原/重做：只記版面（els）。同一種連續操作（打字、方向鍵）1 秒內併成一筆
  const docRef = useRef(doc)
  docRef.current = doc
  const past = useRef<El[][]>([])
  const future = useRef<El[][]>([])
  const last = useRef({ tag: '', t: 0 })
  const remember = (tag = '') => {
    const now = Date.now()
    if (tag && tag === last.current.tag && now - last.current.t < 1000) { last.current.t = now; return }
    last.current = { tag, t: now }
    past.current = [...past.current.slice(-99), docRef.current.els]
    future.current = []
  }
  const undo = () => {
    const prev = past.current.pop()
    if (!prev) return
    future.current.push(docRef.current.els)
    setDoc((d) => ({ ...d, els: prev }))
    setSel([])
  }
  const redo = () => {
    const next = future.current.pop()
    if (!next) return
    past.current.push(docRef.current.els)
    setDoc((d) => ({ ...d, els: next }))
    setSel([])
  }

  const templates: Template[] = [...BUILTIN, ...custom.map((c) => ({ ...c, custom: true }))]
  const { cw, ch } = labelDots(settings)
  const setEls = (els: El[], newSel = sel) => { setDoc((d) => ({ ...d, els })); setSel(newSel) }
  const one = sel.length === 1 ? sel[0] : -1 // 屬性面板、圖層順序只在選一個時能用

  const loadTemplate = (t: Template) => {
    const s = { ...settings, orient: t.orient }
    setSettings(s)
    setDoc({ els: fitTemplate(t, s), values: { ...t.vals } })
    setSel([])
    setTplName(t.name)
    setGallery(false)
    past.current = []
    future.current = []
  }

  const saveTemplate = () => {
    const name = (prompt('範本名稱') || '').trim()
    if (!name) return
    setCustom((c) => [...c.filter((x) => x.name !== name), { name, orient: settings.orient, vals: { ...doc.values }, els: structuredClone(doc.els) }])
    setTplName(name)
  }

  const deleteTemplate = (name: string) => {
    if (!confirm(`刪除「${name}」？`)) return
    setCustom((c) => c.filter((x) => x.name !== name))
  }

  const changeEls = (patches: Patches) =>
    setDoc((d) => ({ ...d, els: d.els.map((e, j) => (patches[j] ? ({ ...e, ...patches[j] } as El) : e)) }))

  const addEl = (el: El) => { remember(); setEls([...doc.els, el], [doc.els.length]) }

  const addKind = (kind: 'text' | 'qr' | 'bar' | 'box') => addEl(
    kind === 'text' ? T(16, 16, cw - 32, 80, '文字', { size: 48, align: 'center' })
      : kind === 'qr' ? Q(16, 16, 160, 'https://')
      : kind === 'bar' ? B(16, 16, cw - 32, 80, '123456789')
      : R(16, 16, cw - 32, 120))

  const addImage = (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0]
    ev.target.value = '' // 同一張圖可以再選一次
    if (file) addImageFile(file)
  }

  const addImageFile = async (file: File) => {
    try {
      const { src, w, h } = await readImageFile(file)
      const k = Math.min((cw * 0.8) / w, (ch * 0.6) / h)
      const iw = Math.round(w * k), ih = Math.round(h * k)
      addEl({ t: 'img', x: Math.round((cw - iw) / 2), y: Math.round((ch - ih) / 2), w: iw, h: ih, src, mode: 'dither', level: 128 })
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    }
  }

  const deleteEl = () => { remember(); setEls(doc.els.filter((_, j) => !sel.includes(j)), []) }

  const duplicate = () => {
    remember()
    const copies = sel.map((i) => ({ ...doc.els[i], x: doc.els[i].x + 12, y: doc.els[i].y + 12 }))
    setEls([...doc.els, ...copies], copies.map((_, n) => doc.els.length + n))
  }

  // 陣列後面的畫在上面
  const reorder = (to: 'top' | 'up' | 'down' | 'bottom') => {
    const n = doc.els.length
    const j = to === 'top' ? n - 1 : to === 'up' ? Math.min(n - 1, one + 1) : to === 'down' ? Math.max(0, one - 1) : 0
    if (j === one) return
    remember()
    const els = [...doc.els]
    els.splice(j, 0, ...els.splice(one, 1))
    setEls(els, [j])
  }

  // 複製／剪下／貼上：元素以 JSON 放進系統剪貼簿，換分頁也貼得過去；也能直接貼圖片或文字
  const pasted = useRef(0) // 連續貼上幾次，每次多錯開一點
  useEffect(() => {
    const onCopy = (ev: ClipboardEvent) => {
      if (isTyping(ev.target) || !sel.length || !ev.clipboardData) return
      ev.preventDefault()
      ev.clipboardData.setData('text/plain', JSON.stringify({ labelEls: sel.map((i) => doc.els[i]) }))
      pasted.current = 0
      if (ev.type === 'cut') deleteEl()
    }
    const onPaste = (ev: ClipboardEvent) => {
      if (isTyping(ev.target) || !ev.clipboardData) return
      const file = [...ev.clipboardData.files].find((f) => f.type.startsWith('image/'))
      const text = ev.clipboardData.getData('text/plain')
      if (!file && !text) return
      ev.preventDefault()
      if (file) return addImageFile(file)
      let els: El[] | undefined
      try { els = JSON.parse(text).labelEls } catch { /* 一般文字 */ }
      if (!Array.isArray(els)) return addEl(T(16, 16, cw - 32, 80, text, { size: 40, align: 'center' }))
      const d = 12 * ++pasted.current
      const copies = els.map((e) => ({ ...e, x: e.x + d, y: e.y + d }))
      remember()
      setEls([...doc.els, ...copies], copies.map((_, n) => doc.els.length + n))
    }
    window.addEventListener('copy', onCopy)
    window.addEventListener('cut', onCopy)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('copy', onCopy)
      window.removeEventListener('cut', onCopy)
      window.removeEventListener('paste', onPaste)
    }
  })

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (isTyping(ev.target)) return
      const mod = ev.ctrlKey || ev.metaKey, key = ev.key.toLowerCase()
      if (key === 'escape') { setTool('select'); setSel([]); return }
      if (mod && key === 'z') { ev.preventDefault(); if (ev.shiftKey) redo(); else undo(); return }
      if (mod && key === 'y') { ev.preventDefault(); redo(); return }
      if (mod && key === 'a') { ev.preventDefault(); setSel(doc.els.map((_, i) => i)); return }
      if (!sel.length) return
      if (mod && key === 'd') { ev.preventDefault(); duplicate(); return }
      if (key === 'delete' || key === 'backspace') { ev.preventDefault(); deleteEl(); return }
      const step = ev.shiftKey ? 10 : 1
      const d = ({ arrowleft: [-step, 0], arrowright: [step, 0], arrowup: [0, -step], arrowdown: [0, step] } as Record<string, number[]>)[key]
      if (!d) return
      ev.preventDefault()
      remember('nudge' + sel.join())
      const els = docRef.current.els
      changeEls(Object.fromEntries(sel.map((i) => [i, { x: els[i].x + d[0], y: els[i].y + d[1] }])))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const changeSettings = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    if ('w' in patch || 'h' in patch) { // 換紙張尺寸：內容跟著等比例縮放
      const a = labelDots(settings), b = labelDots(next)
      const rx = b.cw / a.cw, ry = b.ch / a.ch, k = Math.min(rx, ry)
      remember()
      setDoc((d) => ({ ...d, els: d.els.map((e) => ({
        ...e, x: Math.round(e.x * rx), y: Math.round(e.y * ry), w: Math.round(e.w * rx), h: Math.round(e.h * ry),
        ...(e.t === 'text' && { size: Math.max(10, Math.round(e.size * k)) }),
      }) as El) }))
    }
    if ('w' in patch || 'h' in patch || 'orient' in patch) setSel([])
  }

  // 自訂尺寸：取消選取，讓右側面板顯示標籤設定，游標放到紙寬
  const customPaper = () => { setSel([]); setTimeout(() => document.getElementById('sW')?.focus()) }

  const makeJob = async () => {
    await preloadImages(doc.els.flatMap((e) => (e.t === 'img' ? [e.src] : [])))
    await loadFonts(doc.els.flatMap((e) => (e.t === 'text' ? [{ font: fontString(e, e.size), text: e.text }] : [])))
    const r = rasterize(doc.els, doc.values, settings)
    return { packets: buildJob(r, settings), H: r.H }
  }

  const printer = usePrinter(makeJob, settings.feed)

  // 選一個：對齊標籤；選多個：對齊彼此的外框
  const align = (to: AlignTo) => {
    const es = sel.map((i) => doc.els[i])
    const b = one >= 0 ? { x0: 0, y0: 0, x1: cw, y1: ch }
      : { x0: Math.min(...es.map((e) => e.x)), y0: Math.min(...es.map((e) => e.y)), x1: Math.max(...es.map((e) => e.x + e.w)), y1: Math.max(...es.map((e) => e.y + e.h)) }
    const at = (e: El): Partial<El> =>
      to === 'left' ? { x: b.x0 } : to === 'right' ? { x: b.x1 - e.w } : to === 'hcenter' ? { x: Math.round((b.x0 + b.x1 - e.w) / 2) }
        : to === 'top' ? { y: b.y0 } : to === 'bottom' ? { y: b.y1 - e.h } : { y: Math.round((b.y0 + b.y1 - e.h) / 2) }
    remember()
    changeEls(Object.fromEntries(sel.map((i) => [i, at(doc.els[i])])))
  }

  const fields = fieldNames(doc.els)
  const tools = [
    { kind: 'text', label: '文字', icon: <Type size={22} /> },
    { kind: 'qr', label: 'QR', icon: <QrCode size={22} /> },
    { kind: 'bar', label: '條碼', icon: <Barcode size={22} /> },
    { kind: 'box', label: '框線', icon: <Square size={22} /> },
  ] as const

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><Tag size={20} /><span>標籤</span></div>
        <TemplateButton name={tplName} onOpen={() => setGallery((g) => !g)} onSave={saveTemplate} />
        <PaperPicker s={settings} onChange={(w, h) => changeSettings({ w, h })} onCustom={customPaper} />
        <div className="icons">
          <button id="undo" className="icon" onClick={undo} title="復原 Ctrl+Z" aria-label="復原"><Undo2 size={18} /></button>
          <button id="redo" className="icon" onClick={redo} title="重做 Ctrl+Y" aria-label="重做"><Redo2 size={18} /></button>
        </div>
        <PrintControls p={printer} onPrint={() => setPrinting(true)} />
      </header>

      <nav className="rail" aria-label="新增元素">
        <button id="openGallery" className={gallery ? 'on' : ''} onClick={() => setGallery((g) => !g)}><LayoutTemplate size={22} /><span>範本</span></button>
        {tools.map((t) => (
          <button key={t.kind} id={'add-' + t.kind} onClick={() => { setTool('select'); addKind(t.kind) }}>{t.icon}<span>{t.label}</span></button>
        ))}
        {([['pen', '手繪', <Pencil size={22} />], ['line', '直線', <Minus size={22} />], ['eraser', '橡皮擦', <Eraser size={22} />]] as const).map(([k, label, icon]) => (
          <button key={k} id={'tool-' + k} className={tool === k ? 'on' : ''} aria-pressed={tool === k} title={`${label}（Esc 結束）`}
            onClick={() => { setTool(tool === k ? 'select' : k); setSel([]) }}>{icon}<span>{label}</span></button>
        ))}
        <button id="addImg" onClick={() => fileInput.current?.click()}><ImageIcon size={22} /><span>圖片</span></button>
        <input ref={fileInput} id="imgFile" type="file" accept="image/*" hidden onChange={addImage} />
      </nav>

      <section className="workspace">
        {gallery && <TemplateGallery templates={templates} current={tplName} settings={settings}
          onPick={loadTemplate} onDelete={deleteTemplate} onClose={() => setGallery(false)} />}
        <Stage els={doc.els} values={doc.values} sel={sel} width={cw} height={ch} redrawKey={fontsTick}
          onSelect={setSel} onBegin={() => remember()} onChange={changeEls}
          onValue={(k, v) => setDoc((d) => ({ ...d, values: { ...d.values, [k]: v } }))}
          tool={tool} eraseLw={eraseLw} onDrawn={(el) => { remember(); setEls([...docRef.current.els, el], []) }} />
        <Status text={printer.status} />
      </section>

      <aside className="panel">
        {tool === 'eraser' && (
          <Section title="橡皮擦">
            <div className="fields">
              <Field label="大小">
                <input id="eraseLw" type="range" min={4} max={60} step={2} value={eraseLw} onChange={(e) => setEraseLw(+e.target.value)} />
              </Field>            </div>
          </Section>
        )}
        {sel.length ? (
          <SelectionPanel count={sel.length} single={one >= 0} onDuplicate={duplicate} onDelete={deleteEl} onArrange={reorder} onAlign={align}>
            <PropsPanel el={doc.els[one]} onChange={(p) => { remember('props' + one); changeEls({ [one]: p }) }} />
          </SelectionPanel>
        ) : (
          <>
            {fields.length > 0 && (
              <Section title="內容">
                <FieldsPanel names={fields} values={doc.values}
                  onChange={(k, v) => setDoc((d) => ({ ...d, values: { ...d.values, [k]: v } }))} />
              </Section>
            )}
            {!printing && <Section title="標籤"><LabelSize s={settings} onChange={changeSettings} /></Section>} {/* 列印視窗有同一組欄位，避免 id 重複 */}
          </>
        )}
      </aside>
      {printing && <PrintDialog p={printer} els={doc.els} values={doc.values} s={settings} onSettings={changeSettings} onClose={() => setPrinting(false)} />}
    </div>
  )
}
