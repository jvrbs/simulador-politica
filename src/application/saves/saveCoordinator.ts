import type { EnginePort } from '../ports/enginePort.ts'
import type { SaveContentProblem, SaveKey, SaveRepository, ValidSaveSlot } from '../ports/saveRepository.ts'
import type { GameSession } from '../session/gameSession.ts'
import { createSaveEnvelope } from './saveEnvelope.ts'
import type { SaveEnvelope, SaveFailure } from './saveEnvelope.ts'

export type SaveOperationFailure = { readonly ok: false; readonly message: string; readonly cause?: unknown }

interface SaveDependencies {
  createId(): string
  now(): string
  // eslint-disable-next-line no-unused-vars -- Entrada da fábrica de restauração.
  restore(envelope: SaveEnvelope): { readonly ok: true; readonly port: EnginePort } | SaveFailure
}

export function describeStorageFailure(error: unknown, fallback: string): string {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null
  switch (code) {
    case 'storage-unavailable': return 'O armazenamento de partidas está indisponível neste navegador.'
    case 'storage-denied': return 'O navegador negou acesso ao armazenamento de partidas.'
    case 'open-blocked': return 'Outra aba está bloqueando o banco de partidas. Feche-a e tente novamente.'
    case 'open-timeout': return 'O banco de partidas demorou para responder. Tente novamente.'
    case 'database-version':
    case 'database-schema': return 'O banco de partidas é incompatível com esta versão do jogo.'
    case 'quota-exceeded': return 'O navegador ficou sem espaço para salvar a partida.'
    case 'transaction-aborted':
    case 'transaction-failed': return 'A operação de armazenamento falhou. Tente novamente.'
    case 'connection-closed': return 'A conexão com o banco de partidas foi encerrada. Tente novamente.'
    default: return fallback
  }
}

function unavailableSave(result: SaveContentProblem | { status: 'not-found' }): SaveOperationFailure {
  if (result.status === 'not-found') return { ok: false, message: 'Este save não existe mais.' }
  return {
    ok: false,
    message: result.status === 'incompatible' ? 'Este save é incompatível com a versão atual do jogo.' : 'Este save contém dados inválidos.',
    cause: result.diagnostic,
  }
}

export function createSaveCoordinator(repository: SaveRepository, dependencies: SaveDependencies) {
  return {
    list: () => repository.list(),
    delete: (key: SaveKey) => repository.delete(key),
    async save(session: GameSession, name: string, target?: ValidSaveSlot): Promise<{ ok: true; name: string } | SaveOperationFailure> {
      let state
      try {
        if (session.getSnapshot().status !== 'ready') return { ok: false, message: 'A sessão está indisponível para salvamento.' }
        state = await session.exportState()
      } catch (cause) {
        return { ok: false, message: 'Não foi possível exportar o estado atual da partida.', cause }
      }

      try {
        let previous: SaveEnvelope | undefined
        if (target) {
          const lookup = await repository.get(target.key)
          if (lookup.status !== 'found') return unavailableSave(lookup)
          previous = lookup.envelope
          if (previous.createdAt !== target.createdAt || previous.updatedAt !== target.updatedAt
            || previous.name !== target.name) {
            return { ok: false, message: 'O slot mudou. Atualize a lista antes de sobrescrever.' }
          }
        }
        const now = dependencies.now()
        const envelope = createSaveEnvelope(state, {
          id: previous?.id ?? dependencies.createId(), name,
          createdAt: previous?.createdAt ?? now,
          updatedAt: previous && previous.updatedAt > now ? previous.updatedAt : now,
        })
        if (!envelope.ok) return {
          ok: false,
          message: envelope.path === '$.name' ? envelope.message : 'Não foi possível preparar o save.',
          cause: envelope,
        }
        const mode = previous ? {
          replace: { name: previous.name, createdAt: previous.createdAt, updatedAt: previous.updatedAt },
        } : 'create'
        const result = await repository.put(envelope.envelope, mode)
        switch (result.status) {
          case 'stored': return { ok: true, name: envelope.envelope.name }
          case 'occupied': return { ok: false, message: 'O slot está ocupado ou mudou. Atualize a lista e tente novamente.' }
          case 'not-found': return unavailableSave({ status: 'not-found' })
          default: return unavailableSave(result)
        }
      } catch (cause) {
        return { ok: false, message: describeStorageFailure(cause, 'Não foi possível salvar a partida.'), cause }
      }
    },
    async load(key: SaveKey): Promise<{ ok: true; port: EnginePort } | SaveOperationFailure> {
      try {
        const lookup = await repository.get(key)
        if (lookup.status !== 'found') return unavailableSave(lookup)
        const restored = dependencies.restore(lookup.envelope)
        return restored.ok ? restored : { ok: false, message: 'Não foi possível restaurar esta partida.', cause: restored }
      } catch (cause) {
        return { ok: false, message: describeStorageFailure(cause, 'Não foi possível carregar a partida.'), cause }
      }
    },
  }
}

export type SaveCoordinator = ReturnType<typeof createSaveCoordinator>
