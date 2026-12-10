import { createGameSession } from '../application/session/gameSession.ts'
import type { GameSession } from '../application/session/gameSession.ts'
import { createLocalEngine } from '../infrastructure/engine/localEngineAdapter.ts'

type GenerationFailure = Extract<ReturnType<typeof createLocalEngine>, { ok: false }>

export type CreationError =
  | { kind: 'empty-seed' }
  | { kind: 'generation'; seed: string; result: GenerationFailure }
  | { kind: 'unexpected'; seed: string | undefined; cause: unknown }

export type Creation =
  | { status: 'idle' }
  | { status: 'creating' }
  | { status: 'failed'; error: CreationError }

export type Screen =
  | { kind: 'menu' }
  | { kind: 'new-game'; creation: Creation }
  | { kind: 'game'; session: GameSession }

function randomSeed() {
  const words = globalThis.crypto.getRandomValues(new Uint32Array(2))
  return Array.from(words, (word) => word.toString(16).padStart(8, '0')).join('')
}

const browserDependencies = { createLocalEngine, createGameSession, randomSeed }

export function createGameFlow(
  // eslint-disable-next-line no-unused-vars -- Parâmetro da assinatura do callback de navegação.
  publish: (screen: Screen) => void,
  dependencies = browserDependencies,
) {
  let current: Screen = { kind: 'menu' }
  let closed = false

  function show(next: Screen) {
    current = next
    publish(next)
  }

  return {
    openNewGame() {
      if (!closed && current.kind === 'menu') show({ kind: 'new-game', creation: { status: 'idle' } })
    },
    async startGame(manualSeed: string | undefined): Promise<void> {
      if (closed || current.kind !== 'new-game' || current.creation.status === 'creating') return
      if (manualSeed === '') {
        show({ kind: 'new-game', creation: { status: 'failed', error: { kind: 'empty-seed' } } })
        return
      }

      show({ kind: 'new-game', creation: { status: 'creating' } })
      let seed = manualSeed
      try {
        seed ??= dependencies.randomSeed()
        const result = dependencies.createLocalEngine(seed)
        if (!result.ok) {
          show({ kind: 'new-game', creation: { status: 'failed', error: { kind: 'generation', seed, result } } })
          return
        }
        const session = await dependencies.createGameSession(result.port)
        if (closed) {
          session.dispose()
          return
        }
        show({ kind: 'game', session })
      } catch (cause) {
        if (!closed) {
          show({ kind: 'new-game', creation: { status: 'failed', error: { kind: 'unexpected', seed, cause } } })
        }
      }
    },
    returnToMenu() {
      if (closed || (current.kind === 'new-game' && current.creation.status === 'creating')) return
      const previous = current
      show({ kind: 'menu' })
      if (previous.kind === 'game') previous.session.dispose()
    },
    dispose() {
      closed = true
      const previous = current
      current = { kind: 'menu' }
      if (previous.kind === 'game') previous.session.dispose()
    },
  }
}

export type GameFlow = ReturnType<typeof createGameFlow>
