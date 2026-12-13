import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { SimulationClock } from '../../application/clock/simulationClock.ts'
import type { GameSession } from '../../application/session/gameSession.ts'
import type { SessionSnapshot } from '../../application/store/sessionStore.ts'
import type { SubmitEconomicAction } from '../features/country/NationalPolicies.tsx'
import type { CountryId } from '../../engine/model/world.ts'
import type { CountryChoiceFeedback } from '../features/country/CountryPanel.tsx'
import { AppHeader } from '../components/AppHeader.tsx'
import { TimeControls } from '../features/time/TimeControls.tsx'
import { useGameSessionSnapshot } from '../hooks/useGameSessionSnapshot.ts'
import layout from '../styles/layout.module.css'
import { WorldScreen } from './WorldScreen.tsx'
import styles from './WorldScreen.module.css'

interface GameShellProps {
  session: GameSession
  clock: SimulationClock
  onExit: () => void
  onSave?: () => void
  locked?: boolean
  canPlay?: () => boolean
  // eslint-disable-next-line no-unused-vars -- Snapshot da partida usado pelo diálogo ativo.
  renderDialog?: (snapshot: SessionSnapshot) => ReactNode
}

export function GameShell({ session, clock, onExit, onSave, locked, canPlay, renderDialog }: GameShellProps) {
  const snapshot = useGameSessionSnapshot(session)
  const { game } = snapshot
  const pending = useRef<{ session: GameSession } | null>(null)
  const pendingEconomic = useRef<{ session: GameSession } | null>(null)
  const [feedback, setFeedback] = useState<(CountryChoiceFeedback & { session: GameSession }) | null>(null)

  useEffect(() => () => {
    if (pending.current?.session === session) pending.current = null
    if (pendingEconomic.current?.session === session) pendingEconomic.current = null
  }, [session])

  async function chooseCountry(countryId: CountryId) {
    const current = session.getSnapshot()
    if (canPlay?.() === false || pending.current?.session === session || current.status !== 'ready'
      || current.game.selectedPlayerCountryId !== null) return

    // A referência bloqueia outro clique mesmo antes de o React renderizar o estado pendente.
    const request = { session }
    pending.current = request
    setFeedback({ session, status: 'pending', countryId })

    function canPublish() {
      return pending.current === request && session.getSnapshot().status === 'ready'
    }

    try {
      const result = await session.dispatch({ type: 'choose-country', countryId })
      if (canPublish()) {
        setFeedback(result.ok ? null : { session, status: 'rejected', countryId, message: result.message })
      }
    } catch {
      // A sessão em falha já informa que a tela mostra o último snapshot confirmado.
      if (canPublish()) {
        setFeedback({ session, status: 'rejected', countryId, message: 'Não foi possível confirmar a escolha.' })
      }
    } finally {
      if (pending.current === request) pending.current = null
    }
  }

  const submitEconomicAction: SubmitEconomicAction = async (command) => {
    if (locked || canPlay?.() === false || pendingEconomic.current?.session === session
      || session.getSnapshot().status !== 'ready') return null
    const request = { session }
    pendingEconomic.current = request
    try {
      const result = await session.dispatch(command)
      return pendingEconomic.current === request && session.getSnapshot().status === 'ready' ? result : null
    } finally {
      if (pendingEconomic.current === request) pendingEconomic.current = null
    }
  }

  return (
    <div className={`${layout.page} ${styles.gamePage}`}>
      <AppHeader>
        {game && <div className={layout.seedBadge}>Seed <code className={layout.seedValue}>{game.seed}</code></div>}
        {snapshot.status === 'ready' && onSave && (
          <button className={layout.primary} type="button" onClick={onSave}>Salvar partida</button>
        )}
        <button className={layout.secondary} type="button" onClick={onExit} aria-describedby="save-warning">
          <span aria-hidden="true">←</span> Voltar ao menu
        </button>
      </AppHeader>
      <main className={`${layout.content} ${styles.gameContent}`}>
        {snapshot.status === 'failed' && (
          <div className={layout.alert} role="alert">
            <strong>{snapshot.message}</strong>
            <p>Os dados abaixo são do último snapshot confirmado. Volte ao menu para iniciar outra partida.</p>
          </div>
        )}
        {game ? (
          <>
            <TimeControls clock={clock} date={game.date} locked={locked} canPlay={canPlay} />
            <WorldScreen
              game={game}
              onChooseCountry={snapshot.status === 'ready' && !locked ? chooseCountry : undefined}
              onEconomicAction={snapshot.status === 'ready' && !locked ? submitEconomicAction : undefined}
              choiceFeedback={snapshot.status === 'ready' && feedback?.session === session ? feedback : null}
            />
          </>
        ) : <h1 tabIndex={-1}>Partida encerrada</h1>}
        <p className={layout.saveWarning} id="save-warning">
          Voltar ao menu encerra a sessão. Alterações não salvas podem ser perdidas.
        </p>
      </main>
      {renderDialog?.(snapshot)}
    </div>
  )
}
