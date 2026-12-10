import type { GameSession } from '../../application/session/gameSession.ts'
import { AppHeader } from '../components/AppHeader.tsx'
import { useGameSessionSnapshot } from '../hooks/useGameSessionSnapshot.ts'
import layout from '../styles/layout.module.css'
import { WorldScreen } from './WorldScreen.tsx'

interface GameShellProps {
  session: GameSession
  onExit: () => void
}

export function GameShell({ session, onExit }: GameShellProps) {
  const snapshot = useGameSessionSnapshot(session)
  const { game } = snapshot

  return (
    <div className={layout.page}>
      <AppHeader>
        {game && <div className={layout.seedBadge}>Seed <code className={layout.seedValue}>{game.seed}</code></div>}
        <button className={layout.secondary} type="button" onClick={onExit} aria-describedby="save-warning">
          <span aria-hidden="true">←</span> Voltar ao menu
        </button>
      </AppHeader>
      <main className={layout.content}>
        {snapshot.status === 'failed' && (
          <div className={layout.alert} role="alert">
            <strong>{snapshot.message}</strong>
            <p>Os dados abaixo são do último snapshot confirmado. Volte ao menu para iniciar outra partida.</p>
          </div>
        )}
        {game ? <WorldScreen game={game} /> : <h1 tabIndex={-1}>Partida encerrada</h1>}
        <p className={layout.saveWarning} id="save-warning">
          Salvamento ainda indisponível. Voltar ao menu encerra esta partida.
        </p>
      </main>
    </div>
  )
}
