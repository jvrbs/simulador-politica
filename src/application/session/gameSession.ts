import type { CommandResult, GameCommand } from '../../engine/core/game.ts'
import type { GameSnapshot, GameState } from '../../engine/model/game.ts'
import type { EnginePort } from '../ports/enginePort.ts'
import { createSessionStore } from '../store/sessionStore.ts'
import type { SessionSnapshot } from '../store/sessionStore.ts'

type SessionErrorCode = 'session-failed' | 'session-disposed'

function sessionError(code: SessionErrorCode, cause?: unknown) {
  const message = code === 'session-failed'
    ? 'A sessão está indisponível após uma falha inesperada.'
    : 'A sessão da partida foi descartada.'
  return Object.assign(new Error(message, { cause }), { code })
}

type SessionError = ReturnType<typeof sessionError>

interface QueuedOperation {
  run(): Promise<void>
  // eslint-disable-next-line no-unused-vars -- Parâmetro de assinatura TypeScript.
  cancel(error: SessionError): void
}

function disposePort(port: EnginePort): void {
  try {
    port.dispose()
  } catch (error) {
    globalThis.console.error('Falha ao liberar o adaptador da partida.', error)
  }
}

function openSession(port: EnginePort, initial: GameSnapshot) {
  const store = createSessionStore(initial)
  let connection: { port: EnginePort } | { error: SessionError } = { port }
  const waiting: QueuedOperation[] = []
  let running: QueuedOperation | undefined

  function requirePort(): EnginePort {
    if ('error' in connection) throw connection.error
    return connection.port
  }

  function close(next: Extract<SessionSnapshot, { status: 'failed' | 'disposed' }>, error: SessionError) {
    const previous = connection
    connection = { error }
    running?.cancel(error)
    running = undefined
    for (const operation of waiting.splice(0)) operation.cancel(error)

    store.publish(next)
    if (next.status === 'disposed') store.clearListeners()
    if ('port' in previous) disposePort(previous.port)
  }

  function fail(cause: unknown) {
    const last = store.getSnapshot()
    if (last.status !== 'ready') return
    const error = sessionError('session-failed', cause)
    close({ status: 'failed', game: last.game, message: error.message }, error)
  }

  function startNext() {
    running = waiting.shift()
    if (running) void running.run().then(startNext)
  }

  // eslint-disable-next-line no-unused-vars -- Parâmetro da assinatura do callback.
  function enqueue<Result>(operation: (adapter: EnginePort) => Promise<Result>): Promise<Result> {
    if ('error' in connection) return Promise.reject(connection.error)
    return new Promise((resolve, reject) => {
      waiting.push({
        cancel: reject,
        async run() {
          try {
            resolve(await operation(requirePort()))
          } catch (cause) {
            fail(cause)
          }
        },
      })
      if (!running) startNext()
    })
  }

  return {
    dispatch(command: GameCommand): Promise<CommandResult> {
      return enqueue(async (adapter) => {
        const previousRevision = store.getSnapshot().game?.revision
        const result = await adapter.dispatch(command)
        requirePort()
        if (!result.ok) {
          if (result.revision !== previousRevision) {
            throw new Error('A rejeição do comando divergiu da revisão publicada.')
          }
          return result
        }

        const game = await adapter.getSnapshot()
        requirePort()
        if (game.revision !== result.revision || result.revision - 1 !== previousRevision) {
          throw new Error('O snapshot recebido divergiu da revisão esperada para o comando.')
        }
        store.publish({ status: 'ready', game })
        return result
      })
    },
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    exportState(): Promise<GameState> {
      return enqueue(async (adapter) => {
        const state = await adapter.exportState()
        requirePort()
        if (state.revision !== store.getSnapshot().game?.revision) {
          throw new Error('O estado exportado divergiu da revisão publicada.')
        }
        return state
      })
    },
    dispose() {
      if (store.getSnapshot().status === 'disposed') return
      close({ status: 'disposed', game: null }, sessionError('session-disposed'))
    },
  }
}

export type GameSession = ReturnType<typeof openSession>

/** Recebe a propriedade da porta, inclusive se a leitura inicial falhar. */
export async function createGameSession(port: EnginePort): Promise<GameSession> {
  try {
    return openSession(port, await port.getSnapshot())
  } catch (cause) {
    disposePort(port)
    throw sessionError('session-failed', cause)
  }
}
