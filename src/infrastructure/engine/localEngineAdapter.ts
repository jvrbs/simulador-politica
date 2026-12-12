import type { EnginePort } from '../../application/ports/enginePort.ts'
import { restoreSave } from '../../application/saves/saveEnvelope.ts'
import { createGame, restoreGame } from '../../engine/core/game.ts'
import type { GameCreationResult, GameEngine } from '../../engine/core/game.ts'
import type { GameConfig } from '../../engine/model/game.ts'

type LocalEngineResult =
  | { readonly ok: true; readonly port: EnginePort }
  | Extract<GameCreationResult, { ok: false }>

function adaptLocalEngine(initialEngine: GameEngine): EnginePort {
  let engine: GameEngine | undefined = initialEngine

  function requireEngine(): GameEngine {
    if (!engine) {
      throw Object.assign(new Error('O adaptador local da partida foi descartado.'), { code: 'engine-disposed' })
    }
    return engine
  }

  return {
    async dispatch(command) {
      return requireEngine().dispatch(command)
    },
    async getSnapshot() {
      return requireEngine().getSnapshot()
    },
    async exportState() {
      return requireEngine().exportState()
    },
    dispose() {
      engine = undefined
    },
  }
}

export function createLocalEngine(seed: string, config?: Partial<GameConfig>): LocalEngineResult {
  const result = createGame(seed, config)
  if (!result.ok) return result
  return { ok: true, port: adaptLocalEngine(result.engine) }
}

export function restoreLocalEngine(input: unknown) {
  const result = restoreGame(input)
  if (!result.ok) return result
  return { ok: true as const, port: adaptLocalEngine(result.engine), warnings: result.warnings }
}

export function restoreLocalEngineFromSave(input: unknown) {
  const result = restoreSave(input)
  if (!result.ok) return result
  return { ok: true as const, port: adaptLocalEngine(result.engine), warnings: result.warnings }
}
