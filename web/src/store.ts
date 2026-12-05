// localStorage 可能被停用（無痕、隱私設定），讀寫失敗就退回預設值，不讓畫面壞掉
export function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v === null ? fallback : (JSON.parse(v) as T)
  } catch {
    return fallback
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // 存不了就算了，下次開啟用預設值
  }
}
