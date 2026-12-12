import { assert, vi } from 'vitest'
import type { ClockEnvironment } from '../../src/application/clock/simulationClock.ts'

export function controlledClock() {
  let now = 0
  let visible = true
  let timer: { run: () => void; delayMs: number } | null = null
  const listeners = new Set<() => void>()
  const cancel = vi.fn()
  const unsubscribeVisibility = vi.fn()

  const environment: ClockEnvironment = {
    now: () => now,
    schedule(run, delayMs) {
      assert(timer === null, 'O relógio tentou agendar dois timers simultâneos.')
      const entry = { run, delayMs }
      timer = entry
      return () => {
        cancel()
        if (timer === entry) timer = null
      }
    },
    isVisible: () => visible,
    subscribeVisibility(listener) {
      listeners.add(listener)
      return () => {
        unsubscribeVisibility()
        listeners.delete(listener)
      }
    },
  }
  return {
    environment,
    cancel,
    unsubscribeVisibility,
    getTimer: () => timer,
    elapse(ms: number) { now += ms },
    fireAfter(ms: number) {
      const current = timer
      assert(current, 'Esperava um timer agendado.')
      timer = null
      now += ms
      current.run()
    },
    setVisible(next: boolean) {
      visible = next
      for (const listener of listeners) listener()
    },
  }
}
