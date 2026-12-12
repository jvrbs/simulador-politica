import { useId, useLayoutEffect, useRef } from 'react'
import type { ComponentRef, ReactNode } from 'react'
import styles from './slots.module.css'

interface Props {
  title: string
  busy?: boolean
  onClose: () => void
  children: ReactNode
}

export function SaveDialog({ title, busy, onClose, children }: Props) {
  const dialogRef = useRef<ComponentRef<'dialog'>>(null)
  const headingRef = useRef<ComponentRef<'h2'>>(null)
  const headingId = useId()
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const previous = globalThis.document.activeElement
    dialog.showModal()
    headingRef.current?.focus()
    return () => {
      dialog.close()
      if (previous instanceof globalThis.HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={headingId} onCancel={(event) => {
      event.preventDefault()
      if (!busy) onClose()
    }}>
      <header className={styles.dialogHeader}>
        <h2 id={headingId} ref={headingRef} tabIndex={-1}>{title}</h2>
      </header>
      {children}
    </dialog>
  )
}
