import { useId, useLayoutEffect, useRef } from 'react'
import type { ComponentRef, ReactNode } from 'react'
import type { SaveKey, SaveSlot } from '../../../application/ports/saveRepository.ts'
import type { SlotsState } from '../../gameFlow.ts'
import layout from '../../styles/layout.module.css'
import { GameDate } from '../time/GameDate.tsx'
import styles from './slots.module.css'

const localDateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' })
const pendingText = { saving: 'Salvando partida…', loading: 'Carregando partida…', deleting: 'Excluindo save…' }

function keyLabel(key: SaveKey): string {
  if (typeof key === 'string') return JSON.stringify(key)
  if (typeof key === 'number') return String(key)
  if (key instanceof Date) return key.toISOString()
  if (Array.isArray(key)) return `[${key.map(keyLabel).join(', ')}]`
  const bytes = ArrayBuffer.isView(key)
    ? new Uint8Array(key.buffer, key.byteOffset, key.byteLength) : new Uint8Array(key)
  return `0x${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

export function slotLabel(slot: SaveSlot): string {
  return slot.status === 'valid' ? slot.name : `Registro ${keyLabel(slot.key)}`
}

export function SaveSlotsStatus({ slots }: { slots: SlotsState }) {
  return (
    <>
      {slots.pending && <p role="status">{pendingText[slots.pending]}</p>}
      {slots.notice && <p className={slots.notice.kind === 'success' ? styles.saved : layout.alert}
        role={slots.notice.kind === 'success' ? 'status' : 'alert'}>{slots.notice.message}</p>}
    </>
  )
}

interface SaveSlotsProps {
  slots: SlotsState
  onRefresh: () => void
  // eslint-disable-next-line no-unused-vars -- Argumento do callback de apresentação.
  renderActions: (slot: SaveSlot) => ReactNode
}

export function SaveSlots({ slots, onRefresh, renderActions }: SaveSlotsProps) {
  if (slots.list.status === 'loading') return <p role="status">Consultando partidas salvas…</p>
  if (slots.list.status === 'failed') return (
    <div className={layout.alert}>
      <p role="alert">{slots.list.message}</p>
      <button className={layout.secondary} type="button" onClick={onRefresh} disabled={slots.pending !== null}>Tentar novamente</button>
    </div>
  )
  return (
    <>
      {slots.list.entries.length === 0 ? <p className={styles.muted}>Nenhuma partida salva.</p> : (
        <ul className={styles.list}>
          {slots.list.entries.map((slot) => (
            <li className={styles.slot} key={keyLabel(slot.key)}>
              <div className={styles.slotHead}>
                <h3>{slotLabel(slot)}</h3>
                <span className={slot.status === 'valid' ? styles.compatible : styles.unusable}>
                  {slot.status === 'valid' ? 'Compatível' : slot.status === 'incompatible' ? 'Incompatível' : 'Inválido'}
                </span>
              </div>
              {slot.status === 'valid' ? (
                <dl className={styles.metadata}>
                  <div><dt>Seed</dt><dd><code>{slot.seed || 'Seed vazia'}</code></dd></div>
                  <div><dt>Data do mundo</dt><dd><GameDate date={slot.date} /></dd></div>
                  <div><dt>Nação</dt><dd>{slot.countryName ?? 'Ainda não escolhida'}</dd></div>
                  <div><dt>Último salvamento (hora local)</dt><dd>
                    <time dateTime={slot.updatedAt}>{localDateTime.format(new Date(slot.updatedAt))}</time>
                  </dd></div>
                </dl>
              ) : <p className={styles.help}>{slot.diagnostic.message}</p>}
              {renderActions(slot)}
            </li>
          ))}
        </ul>
      )}
      <button className={`${layout.secondary} ${styles.refresh}`} type="button" onClick={onRefresh}
        disabled={slots.pending !== null}>Atualizar lista</button>
    </>
  )
}

interface ConfirmationProps {
  children: ReactNode
  confirmLabel: string
  onCancel: () => void
  onConfirm: () => void
}

export function SlotConfirmation({ children, confirmLabel, onCancel, onConfirm }: ConfirmationProps) {
  const cancelRef = useRef<ComponentRef<'button'>>(null)
  const labelId = useId()
  useLayoutEffect(() => {
    const previous = globalThis.document.activeElement
    cancelRef.current?.focus()
    return () => {
      if (previous instanceof globalThis.HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  return (
    <div className={styles.confirmation} role="group" aria-labelledby={labelId}>
      <p id={labelId}>{children}</p>
      <div className={styles.actions}>
        <button ref={cancelRef} type="button" className={layout.secondary} onClick={onCancel}>Cancelar</button>
        <button type="button" className={layout.primary} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </div>
  )
}
