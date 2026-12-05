import { useEffect, useRef, useState } from 'react'
import { Bluetooth, BluetoothConnected, Printer as PrinterIcon, X } from 'lucide-react'
import { onFontLoad } from '../label/fonts'
import { onImageLoad } from '../label/image'
import { drawLabel, labelDots } from '../label/render'
import type { El, Settings, Values } from '../label/types'
import { LabelSize, PaperPicker, PrintSettings } from './Panels'
import type { PrinterState } from './PrinterBar'

function Preview({ els, values, s }: { els: El[]; values: Values; s: Settings }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => onImageLoad(() => setTick((n) => n + 1)), [])
  useEffect(() => onFontLoad(() => setTick((n) => n + 1)), [])
  const { cw, ch } = labelDots(s)
  useEffect(() => { drawLabel(ref.current!.getContext('2d')!, els, values) }, [els, values, cw, ch, tick])
  return <canvas ref={ref} width={cw} height={ch} />
}

// 列印前確認：預覽、紙張、份數、印表機，一個地方看完再印
export function PrintDialog({ p, els, values, s, onSettings, onClose }: {
  p: PrinterState; els: El[]; values: Values; s: Settings; onSettings: (patch: Partial<Settings>) => void; onClose: () => void
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="列印">
        <div className="modal-preview"><Preview els={els} values={values} s={s} /></div>
        <div className="modal-side">
          <div className="section-head">
            <h2>列印</h2>
            <button className="icon" onClick={onClose} aria-label="關閉"><X size={18} /></button>
          </div>

          <div className="fields">
            <label>印表機</label>
            <div className="row">
              <button id="dlgConnect" className={'chip' + (p.connected ? ' on' : '')} onClick={() => p.connect('ble')}>
                {p.connected ? <BluetoothConnected size={18} /> : <Bluetooth size={18} />}
                <span>{p.connected ? p.name : '連線'}</span>
              </button>
              <button id="connectSpp" className="link" onClick={() => p.connect('spp')} title="傳統藍牙序列埠，要先在系統配對">SPP</button>
            </div>
            <label htmlFor="paper">紙張</label>
            <PaperPicker s={s} onChange={(w, h) => onSettings({ w, h })} onCustom={() => document.getElementById('sW')?.focus()} />
          </div>
          <LabelSize s={s} onChange={onSettings} />
          <div className="fields">
            <label htmlFor="copies">份數</label>
            <input id="copies" type="number" min={1} max={50} value={p.copies}
              onChange={(e) => p.setCopies(Math.max(1, Math.min(50, +e.target.value || 1)))} />
          </div>
          <PrintSettings s={s} onChange={onSettings} />
          <div className="row">
            <button id="learn" disabled={!p.ready} onClick={p.learn} title="讓印表機重新量測標籤位置">校正</button>
            <button id="push" disabled={!p.ready} onClick={p.push} title="往外多送一小段紙">送紙</button>
          </div>

          <div className="modal-actions">
            <button onClick={onClose}>取消</button>
            <button id="doPrint" className="primary" disabled={!p.ready} onClick={() => { p.print(); onClose() }}>
              <PrinterIcon size={18} /><span>{p.copies > 1 ? `列印 ${p.copies} 張` : '列印'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
