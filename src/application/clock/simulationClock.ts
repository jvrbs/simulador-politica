import { calendarConfig } from '../../engine/config/calendar.ts'
import { maxGameDay } from '../../engine/core/calendar.ts'
import type { GameSession } from '../session/gameSession.ts'
import type { SessionListener } from '../store/sessionStore.ts'
import { clockConfig } from './clockConfig.ts'
import type { SimulationSpeed } from './clockConfig.ts'

export interface ClockEnvironment {
  now(): number
  // eslint-disable-next-line no-unused-vars -- Parâmetros do contrato do agendador.
  schedule(callback: () => void, delayMs: number): () => void
  isVisible(): boolean
  // eslint-disable-next-line no-unused-vars -- Parâmetro do contrato de visibilidade.
  subscribeVisibility(listener: () => void): () => void
}

type ClockState =
  | { status: 'awaiting-country' | 'paused' | 'running' | 'hidden' | 'disposed' }
  | { status: 'blocked'; message: string }

export type SimulationClockSnapshot = Readonly<ClockState & {
  speed: SimulationSpeed
  finishingAdvance: boolean
}>

const lastDayMessage = 'A partida chegou ao último dia do calendário.'
const { millisecondsPerDayAtBaseSpeed: dayDuration } = clockConfig

export function createSimulationClock(session: GameSession, environment: ClockEnvironment) {
  const listeners = new Set<SessionListener>()
  let state: ClockState = { status: clockConfig.initialStatus }
  let speed = clockConfig.initialSpeed
  let advancing = false
  let scheduled: { cancel: () => void } | null = null
  let lastTime = 0
  // Milissegundos ponderados pela velocidade, com um dia representado por dayDuration.
  let progress = 0
  let snapshot: SimulationClockSnapshot = Object.freeze({ ...state, speed, finishingAdvance: false })

  function publish() {
    const finishingAdvance = advancing && (state.status === 'paused' || state.status === 'hidden')
    if (snapshot.status === state.status && snapshot.speed === speed && snapshot.finishingAdvance === finishingAdvance
      && (state.status !== 'blocked' || (snapshot.status === 'blocked' && snapshot.message === state.message))) return

    snapshot = Object.freeze({ ...state, speed, finishingAdvance })
    for (const listener of [...listeners]) {
      if (!listeners.has(listener)) continue
      try {
        listener()
      } catch (error) {
        globalThis.console.error('Falha ao notificar um observador do relógio.', error)
      }
    }
  }

  function resetInterval() {
    const previous = scheduled
    scheduled = null
    previous?.cancel()
    progress = 0
    if (state.status === 'running') lastTime = environment.now()
  }

  function transition(next: ClockState) {
    state = next
    resetInterval()
    publish()
    scheduleNext()
  }

  function synchronize() {
    if (state.status === 'disposed') return
    const current = session.getSnapshot()
    if (current.status === 'disposed') dispose()
    else if (current.status === 'failed') transition({ status: 'blocked', message: current.message })
    else if (state.status === 'blocked') return
    else if (current.game.day >= maxGameDay) transition({ status: 'blocked', message: lastDayMessage })
    else if (current.game.selectedPlayerCountryId === null) transition({ status: 'awaiting-country' })
    else if (!environment.isVisible()) transition({ status: 'hidden' })
    else if (state.status === 'awaiting-country' || state.status === 'hidden') transition({ status: 'paused' })
  }

  async function advance(days: number) {
    advancing = true
    try {
      const result = await session.dispatch({ type: 'advance-days', days })
      if (getSnapshot().status === 'disposed') return
      if (!result.ok) transition({ status: 'blocked', message: result.message })
    } catch {
      synchronize()
      if (state.status !== 'blocked' && state.status !== 'disposed') {
        transition({ status: 'blocked', message: 'Não foi possível avançar o calendário.' })
      }
    } finally {
      advancing = false
      if (state.status !== 'disposed') {
        // O intervalo gasto aguardando a sessão fica fora da próxima medição.
        if (state.status === 'running') lastTime = environment.now()
        publish()
        scheduleNext()
      }
    }
  }

  function tick() {
    synchronize()
    const current = session.getSnapshot()
    if (state.status !== 'running' || current.status !== 'ready') return

    const now = environment.now()
    const elapsed = Math.min(now - lastTime, clockConfig.maxElapsedMilliseconds)
    lastTime = now
    progress += elapsed * speed
    const days = Math.min(Math.floor(progress / dayDuration), calendarConfig.maxDaysPerCommand, maxGameDay - current.game.day)
    progress %= dayDuration
    if (days > 0) void advance(days)
    else scheduleNext()
  }

  function scheduleNext() {
    if (state.status !== 'running' || advancing || scheduled) return
    const execution = { cancel: () => {} }
    scheduled = execution
    execution.cancel = environment.schedule(() => {
      if (scheduled !== execution) return
      scheduled = null
      tick()
    }, Math.ceil((dayDuration - progress) / speed))
  }

  function dispose() {
    if (state.status === 'disposed') return
    unsubscribeSession()
    unsubscribeVisibility()
    transition({ status: 'disposed' })
    listeners.clear()
  }

  function getSnapshot() {
    return snapshot
  }

  const unsubscribeSession = session.subscribe(synchronize)
  const unsubscribeVisibility = environment.subscribeVisibility(synchronize)
  synchronize()

  return {
    getSnapshot,
    subscribe(listener: SessionListener) {
      if (state.status === 'disposed') return () => {}
      const subscription = () => listener()
      listeners.add(subscription)
      return () => { listeners.delete(subscription) }
    },
    resume() {
      synchronize()
      if (state.status === 'paused') transition({ status: 'running' })
    },
    pause() {
      if (state.status === 'running') transition({ status: 'paused' })
    },
    setSpeed(next: SimulationSpeed) {
      if (state.status === 'disposed' || state.status === 'blocked' || next === speed
        || !clockConfig.speeds.includes(next)) return
      speed = next
      resetInterval()
      publish()
      scheduleNext()
    },
    dispose,
  }
}

export type SimulationClock = ReturnType<typeof createSimulationClock>
