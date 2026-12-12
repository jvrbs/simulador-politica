import { createSimulationClock } from '../../application/clock/simulationClock.ts'
import type { ClockEnvironment } from '../../application/clock/simulationClock.ts'
import type { GameSession } from '../../application/session/gameSession.ts'

const browserEnvironment: ClockEnvironment = {
  now: () => globalThis.performance.now(),
  schedule(callback, delayMs) {
    const timer = globalThis.setTimeout(callback, delayMs)
    return () => globalThis.clearTimeout(timer)
  },
  isVisible: () => globalThis.document.visibilityState === 'visible',
  subscribeVisibility(listener) {
    globalThis.document.addEventListener('visibilitychange', listener)
    return () => globalThis.document.removeEventListener('visibilitychange', listener)
  },
}

export function createBrowserSimulationClock(session: GameSession) {
  return createSimulationClock(session, browserEnvironment)
}
