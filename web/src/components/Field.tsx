import { cloneElement, useId, type ReactElement } from 'react'

// 標籤＋輸入框一列（放在 .fields 兩欄格線裡），用 htmlFor 綁好讓螢幕閱讀器念得出來
export function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const auto = useId()
  const id = children.props.id ?? auto
  return (
    <>
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id })}
    </>
  )
}
