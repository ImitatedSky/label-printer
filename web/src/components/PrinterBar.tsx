import { useEffect, useMemo, useRef, useState } from 'react'
import { Bluetooth, BluetoothConnected, Printer as PrinterIcon } from 'lucide-react'
import { CMD, type Bytes } from '../printer/protocol'
import { Printer, sleep } from '../printer/transport'

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

export type PrinterState = ReturnType<typeof usePrinter>

// 印表機連線與動作；上方工具列和列印視窗共用
export function usePrinter(makeJob: () => Promise<{ packets: Bytes[]; H: number }>, feed: number) {
  const printer = useMemo(() => new Printer(), [])
  const [connected, setConnected] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copies, setCopies] = useState(1)
  const [status, setStatus] = useState(navigator.bluetooth ? '' : '此瀏覽器不支援藍牙，請用 Chrome 或 Edge')
  const pushed = useRef(0)

  useEffect(() => {
    printer.onDisconnect = () => { setConnected(false); setStatus('已斷線，請重新連線') }
  }, [printer])

  const connect = async (kind: 'ble' | 'spp') => {
    try {
      setStatus(kind === 'ble' ? '尋找印表機…' : '清單裡選印表機的序列埠…')
      await (kind === 'ble' ? printer.connectBle() : printer.connectSerial())
      setConnected(true)
      setStatus('已連線 ' + printer.name)
    } catch (e) {
      setStatus('連線失敗：' + message(e))
    }
  }

  const guarded = async (fn: () => Promise<void>) => {
    setBusy(true)
    try { await fn() } catch (e) { setStatus('失敗：' + message(e)) }
    setBusy(false)
  }

  const print = () => guarded(async () => {
    const { packets, H } = await makeJob()
    for (let c = 1; c <= copies; c++) {
      setStatus(`列印中 ${c}/${copies}`)
      for (const p of packets) { await printer.send(p); await sleep(30) }
      await sleep(1500 + H * 3) // 等這張印完再送下一張
    }
    setStatus('完成')
  })

  const learn = () => guarded(async () => {
    setStatus('校正中，印表機會量測並送出標籤…')
    printer.replies = []
    await printer.send(Uint8Array.from(CMD.learn))
    await sleep(6000)
    setStatus('校正完成')
  })

  // 每按一次多送 40 點（約 5mm），用來找連續紙補送要設多少
  const push = () => guarded(async () => {
    await printer.send(Uint8Array.from(CMD.feed(40)))
    pushed.current += 40
    setStatus(`已多送 ${pushed.current} 點，若剛好撕得下來，連續紙補送就設 ${feed + pushed.current}`)
  })

  return { connected, busy, ready: connected && !busy, name: printer.name, copies, setCopies, status, connect, print, learn, push }
}

// 上方工具列右側：連線狀態、列印（打開列印視窗）
export function PrintControls({ p, onPrint }: { p: PrinterState; onPrint: () => void }) {
  return (
    <div className="print-controls">
      <button id="connect" className={'chip' + (p.connected ? ' on' : '')} onClick={() => p.connect('ble')}
        title={p.connected ? '重新連線' : '連線印表機'}>
        {p.connected ? <BluetoothConnected size={18} /> : <Bluetooth size={18} />}
        <span>{p.connected ? p.name : '連線'}</span>
      </button>
      <button id="print" className="primary" disabled={p.busy} onClick={onPrint}>
        <PrinterIcon size={18} /><span>列印</span>
      </button>
    </div>
  )
}

export function Status({ text }: { text: string }) {
  return <div id="status" className={'status' + (text ? ' show' : '')} role="status">{text}</div>
}
