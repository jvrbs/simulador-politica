import { useSyncExternalStore } from 'react'
import type { GameSession } from '../../application/session/gameSession.ts'

export function useGameSessionSnapshot(session: GameSession) {
  return useSyncExternalStore(session.subscribe, session.getSnapshot)
}
