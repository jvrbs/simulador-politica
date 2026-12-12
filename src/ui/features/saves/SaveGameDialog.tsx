import { useId, useState } from 'react'
import { saveNameMaxLength } from '../../../application/saves/saveEnvelope.ts'
import type { ValidSaveSlot } from '../../../application/ports/saveRepository.ts'
import type { GameSnapshot } from '../../../engine/model/game.ts'
import type { SlotsState } from '../../gameFlow.ts'
import layout from '../../styles/layout.module.css'
import { GameDate } from '../time/GameDate.tsx'
import { SaveDialog } from './SaveDialog.tsx'
import { SaveSlots, SaveSlotsStatus, SlotConfirmation } from './SaveSlots.tsx'
import styles from './slots.module.css'

interface Props {
  game: GameSnapshot
  slots: SlotsState
  canSave: boolean
  onClose: () => void
  onRefresh: () => void
  // eslint-disable-next-line no-unused-vars -- Parâmetros do callback de salvamento.
  onSave: (name: string, target?: ValidSaveSlot) => void
}

export function SaveGameDialog({ game, slots, canSave, onClose, onRefresh, onSave }: Props) {
  const country = game.selectedPlayerCountryId === null ? null : game.world.countries[game.selectedPlayerCountryId]
  const [name, setName] = useState(() => country ? `Partida de ${country.name}` : 'Partida sem nação')
  const [target, setTarget] = useState<ValidSaveSlot | null>(null)
  const nameId = useId()
  const pending = slots.pending !== null
  const confirming = target !== null && slots.list.status === 'ready' && slots.list.entries.includes(target)

  return (
    <SaveDialog title="Salvar partida" busy={pending} onClose={onClose}>
      <p className={styles.muted}>Partida pausada · <GameDate date={game.date} /> · {country?.name ?? 'Nação ainda não escolhida'}</p>
      <SaveSlotsStatus slots={slots} />
      {!canSave && <p className={layout.alert} role="alert">A sessão está indisponível para salvamento.</p>}
      <form className={styles.form} onSubmit={(event) => {
        event.preventDefault()
        if (!pending && canSave && !confirming) onSave(name)
      }}>
        <label htmlFor={nameId}>Nome da partida</label>
        <div className={styles.formRow}>
          <input id={nameId} className={styles.name} value={name} required maxLength={saveNameMaxLength}
            disabled={pending || !canSave || confirming} onChange={(event) => setName(event.currentTarget.value)} />
          <button type="submit" className={layout.primary} disabled={pending || !canSave || confirming}>Criar slot</button>
        </div>
      </form>
      <h3 className={styles.sectionTitle}>Slots existentes</h3>
      <SaveSlots slots={slots} onRefresh={onRefresh} renderActions={(slot) => (
        slot.status === 'valid' && (
          <>
            <button type="button" className={layout.secondary} disabled={pending || !canSave || (confirming && target !== slot)}
              aria-label={`Sobrescrever ${slot.name}`} onClick={() => setTarget(slot)}>Sobrescrever</button>
            {target === slot && (
              <SlotConfirmation confirmLabel="Confirmar sobrescrita" onCancel={() => setTarget(null)} onConfirm={() => {
                setTarget(null)
                onSave(slot.name, slot)
              }}>Substituir “{slot.name}” pelo estado atual da partida?</SlotConfirmation>
            )}
          </>
        )
      )} />
      <footer className={styles.dialogFooter}>
        <button className={layout.secondary} type="button" disabled={pending} onClick={onClose}>
          {slots.notice?.kind === 'success' ? 'Fechar' : 'Cancelar'}
        </button>
      </footer>
    </SaveDialog>
  )
}
