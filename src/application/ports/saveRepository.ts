import type { GameState } from '../../engine/model/game.ts'
import type { GameDate } from '../../engine/model/calendar.ts'
import type { WorldValidationIssue } from '../../engine/world/validateWorld.ts'
import type { SaveEnvelope, SaveFailure } from '../saves/saveEnvelope.ts'

// Saves válidos usam IDs textuais. Uma chave física de um registro defeituoso ainda pode ser removida.
export type SaveKey = string | number | Date | ArrayBuffer | ArrayBufferView<ArrayBuffer> | SaveKey[]

export type SaveContentProblem =
  | { readonly status: 'invalid'; readonly diagnostic: Extract<SaveFailure, { code: 'invalid-envelope' | 'invalid-state' }> }
  | { readonly status: 'incompatible'; readonly diagnostic: Exclude<SaveFailure, { code: 'invalid-envelope' | 'invalid-state' }> }

type UnusableSave = SaveContentProblem & { readonly key: SaveKey }

export type ValidSaveSlot = Omit<SaveEnvelope, 'state'> & {
  readonly status: 'valid'
  readonly key: string
  readonly schemaVersion: GameState['schemaVersion']
  readonly seed: string
  readonly date: GameDate
  readonly countryName: string | null
  readonly warnings: readonly WorldValidationIssue[]
}

export type SaveSlot = ValidSaveSlot | UnusableSave

export type SaveLookup =
  | { readonly status: 'found'; readonly envelope: SaveEnvelope; readonly warnings: readonly WorldValidationIssue[] }
  | { readonly status: 'not-found' }
  | UnusableSave

export type SaveWrite = { readonly status: 'stored' | 'occupied' | 'not-found' } | SaveContentProblem
export type SaveWriteMode = 'create' | 'upsert' | {
  readonly replace: Pick<SaveEnvelope, 'name' | 'createdAt' | 'updatedAt'>
}

export type SaveStorageErrorCode =
  | 'storage-unavailable' | 'storage-denied' | 'repository-closed' | 'connection-closed'
  | 'open-failed' | 'open-blocked' | 'open-timeout' | 'database-version' | 'database-schema'
  | 'invalid-key' | 'quota-exceeded' | 'clone-failed' | 'transaction-aborted' | 'transaction-failed'

export interface SaveStorageError extends Error {
  readonly code: SaveStorageErrorCode
}

/** As Promises rejeitam com SaveStorageError quando a operação de armazenamento falha. */
export interface SaveRepository {
  list(): Promise<readonly SaveSlot[]>
  // eslint-disable-next-line no-unused-vars -- Parâmetro do contrato do repositório.
  get(key: SaveKey): Promise<SaveLookup>
  // eslint-disable-next-line no-unused-vars -- Parâmetros do contrato do repositório.
  put(envelope: SaveEnvelope, mode?: SaveWriteMode): Promise<SaveWrite>
  // eslint-disable-next-line no-unused-vars -- Parâmetro do contrato do repositório.
  delete(key: SaveKey): Promise<'deleted' | 'not-found'>
  /** Encerra a instância permanentemente. Transações já iniciadas podem terminar. */
  dispose(): void
}
