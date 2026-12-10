import type { CommandResult, GameCommand } from '../../engine/core/game.ts'
import type { GameSnapshot, GameState } from '../../engine/model/game.ts'

export interface EnginePort {
  // eslint-disable-next-line no-unused-vars -- Parâmetro de assinatura TypeScript.
  dispatch(command: GameCommand): Promise<CommandResult>
  /** Retorna um snapshot protegido em runtime. */
  getSnapshot(): Promise<GameSnapshot>
  exportState(): Promise<GameState>
  /** Idempotente. As operações iniciadas após o descarte rejeitam suas Promises. */
  dispose(): void
}
