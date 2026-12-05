// 兩種連線：BLE（Web Bluetooth，服務 0xFF00）與 SPP（Web Serial，傳統藍牙序列埠）
import type { Bytes } from './protocol'

// 寫成完整 UUID 字串：iPhone 上的 Bluefy 不一定認得 0xff00 這種短的數字寫法
const uuid = (n: string) => `0000${n}-0000-1000-8000-00805f9b34fb`
const SERVICE = uuid('ff00')
const WRITE_CHAR = uuid('ff02')
const CREDIT_CHAR = uuid('ff03')
const NOTIFY_CHARS = [uuid('ff01'), CREDIT_CHAR]

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
// iPhone（Bluefy）上照片印到一半會掉資料：包小一點、一次只送一包
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
const toHex = (v: DataView) => [...new Uint8Array(v.buffer)].map((b) => b.toString(16).padStart(2, '0')).join('')

export class Printer {
  private char?: BluetoothRemoteGATTCharacteristic
  private writer?: WritableStreamDefaultWriter<Uint8Array>
  private port?: SerialPort
  private credit = 0
  private maxCredit = 1 // 看過的最大額度＝印表機緩衝全空
  private chunk = 170
  private creditWaiter?: () => void
  name = ''
  replies: string[] = []
  onDisconnect?: () => void

  get connected() {
    return !!(this.char || this.writer)
  }

  async connectBle() {
    if (!navigator.bluetooth) throw new Error('此瀏覽器不支援藍牙，請用 Chrome 或 Edge')
    let step = '選擇裝置'
    try {
      await this.openBle((s) => { step = s })
    } catch (e) { // Bluefy 的錯誤只是一個數字，標上步驟才知道卡在哪
      throw new Error(`${step}：${e instanceof Error ? e.message : String(e)}`)
    }
  }

  private async openBle(at: (step: string) => void) {
    const device = await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'HM-' }], optionalServices: [SERVICE] })
    device.addEventListener('gattserverdisconnected', () => {
      this.char = undefined
      this.onDisconnect?.()
    })
    at('連線')
    const server = await device.gatt!.connect()
    at('找服務')
    const svc = await server.getPrimaryService(SERVICE)
    at('找寫入特徵')
    this.char = await svc.getCharacteristic(WRITE_CHAR)
    this.writer = undefined
    this.credit = 0
    this.maxCredit = 1
    for (const u of NOTIFY_CHARS) {
      at('開通知 ' + u.slice(4, 8))
      const c = await svc.getCharacteristic(u)
      c.addEventListener('characteristicvaluechanged', () => {
        const v = c.value
        if (!v) return
        this.replies = [...this.replies, toHex(v)].slice(-20)
        if (u === CREDIT_CHAR) this.onCredit(v)
      })
      await c.startNotifications()
    }
    this.name = device.name ?? '印表機'
  }

  // FF03 的流量控制（實機量到）：01 n = 可以再寫 n 次；02 LL HH = 每次最多寫幾 bytes。連上時給 01 04、02 aa 00
  private onCredit(v: DataView) {
    if (v.getUint8(0) === 1) { this.credit += v.getUint8(1); this.maxCredit = Math.max(this.maxCredit, this.credit) }
    else if (v.getUint8(0) === 2 && v.byteLength >= 3) this.chunk = v.getUint16(1, true)
    this.creditWaiter?.()
  }

  private async takeCredit(need = 1) {
    const deadline = Date.now() + 5000
    while (this.credit < need) {
      if (Date.now() > deadline) throw new Error('印表機沒有回應，請重開印表機再連線')
      await new Promise<void>((r) => { this.creditWaiter = r; setTimeout(r, 200) })
    }
    this.credit--
  }

  // 先在作業系統把印表機配對好，它會變成一個序列埠（Windows 上是 COMx）
  async connectSerial() {
    if (!navigator.serial) throw new Error('此瀏覽器不支援 Web Serial，請用 Chrome 或 Edge')
    const port = await navigator.serial.requestPort()
    await port.open({ baudRate: 115200 })
    this.port = port
    this.writer = port.writable!.getWriter()
    this.char = undefined
    this.name = 'SPP 序列埠'
  }

  // 藍牙序列埠連不到印表機時（睡著、被手機連走）寫入會一直卡住，所以要有逾時
  private async writeSerial(chunk: Bytes) {
    let timer = 0
    const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 8000) })
    try {
      await Promise.race([this.writer!.write(chunk), timeout])
    } catch {
      const port = this.port
      this.writer?.abort().catch(() => {})
      this.writer = this.port = undefined
      port?.close().catch(() => {})
      this.onDisconnect?.()
      throw new Error('印表機沒有回應：可能睡著了或被手機連走。請重開印表機、關掉手機藍牙，再重新連線')
    } finally {
      clearTimeout(timer)
    }
  }

  async send(bytes: Bytes) {
    if (this.writer) {
      for (let i = 0; i < bytes.length; i += 1024) await this.writeSerial(bytes.subarray(i, i + 1024))
      return
    }
    const c = this.char
    if (!c) throw new Error('尚未連線')
    // 照印表機給的額度寫：不等額度會塞爆它的緩衝區，大圖印到一半就斷
    const size = IOS ? Math.min(this.chunk, 100) : this.chunk
    for (let i = 0; i < bytes.length; i += size) {
      await this.takeCredit(IOS ? this.maxCredit : 1)
      const part = bytes.slice(i, i + size) // 要複製：Bluefy 會忽略 subarray 的起點，每包都從頭送
      await (c.writeValueWithoutResponse ? c.writeValueWithoutResponse(part) : c.writeValue(part)) // 舊版 Bluefy 只有 writeValue
    }
  }
}
