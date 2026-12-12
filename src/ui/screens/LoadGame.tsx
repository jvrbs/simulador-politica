import { useState } from 'react'
import type { SaveSlot, ValidSaveSlot } from '../../application/ports/saveRepository.ts'
import { AppHeader } from '../components/AppHeader.tsx'
import { SaveSlots, SaveSlotsStatus, SlotConfirmation, slotLabel } from '../features/saves/SaveSlots.tsx'
import slotsStyles from '../features/saves/slots.module.css'
import type { SlotsState } from '../gameFlow.ts'
import layout from '../styles/layout.module.css'

interface Props {
  slots: SlotsState
  onBack: () => void
  onRefresh: () => void
  // eslint-disable-next-line no-unused-vars -- Parâmetro do callback de carregamento.
  onLoad: (slot: ValidSaveSlot) => void
  // eslint-disable-next-line no-unused-vars -- Parâmetros do callback de exclusão.
  onDelete: (slot: SaveSlot, label: string) => void
}

export function LoadGame({ slots, onBack, onRefresh, onLoad, onDelete }: Props) {
  const [deleting, setDeleting] = useState<SaveSlot | null>(null)
  const pending = slots.pending !== null
  const confirming = deleting !== null && slots.list.status === 'ready' && slots.list.entries.includes(deleting)
  return (
    <div className={layout.page}>
      <AppHeader>
        <button className={layout.secondary} type="button" onClick={onBack} disabled={pending}>Voltar ao menu</button>
      </AppHeader>
      <main className={layout.content}>
        <header className={layout.heading}>
          <h1 tabIndex={-1}>Carregar partida</h1>
          <p>Escolha uma partida salva neste navegador.</p>
        </header>
        <SaveSlotsStatus slots={slots} />
        <SaveSlots slots={slots} onRefresh={onRefresh} renderActions={(slot) => (
          <>
            <div className={slotsStyles.actions}>
              {slot.status === 'valid' && <button className={layout.primary} type="button" disabled={pending || confirming}
                aria-label={`Carregar ${slot.name}`} onClick={() => onLoad(slot)}>Carregar</button>}
              <button className={layout.secondary} type="button" disabled={pending || (confirming && deleting !== slot)}
                aria-label={`Excluir ${slotLabel(slot)}`} onClick={() => setDeleting(slot)}>Excluir</button>
            </div>
            {deleting === slot && (
              <SlotConfirmation confirmLabel="Confirmar exclusão" onCancel={() => setDeleting(null)} onConfirm={() => {
                setDeleting(null)
                onDelete(slot, slotLabel(slot))
              }}>Excluir “{slotLabel(slot)}”? Esta ação é permanente.</SlotConfirmation>
            )}
          </>
        )} />
      </main>
    </div>
  )
}
