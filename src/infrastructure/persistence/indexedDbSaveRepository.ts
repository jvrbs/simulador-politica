import type { SaveContentProblem, SaveKey, SaveRepository, SaveSlot, SaveWrite } from '../../application/ports/saveRepository.ts'
import { validateSaveEnvelope } from '../../application/saves/saveEnvelope.ts'
import type { SaveFailure } from '../../application/saves/saveEnvelope.ts'
import { dayToDate } from '../../engine/core/calendar.ts'
import { createIndexedDbConnection, indexedDbSaveSettings } from './indexedDbConnection.ts'
import type { IndexedDbSaveOptions } from './indexedDbConnection.ts'
import { indexedDbError } from './indexedDbStorageError.ts'

export { indexedDbSaveSettings } from './indexedDbConnection.ts'

// eslint-disable-next-line no-unused-vars -- Parâmetros da leitura síncrona do resultado do pedido.
type ObserveRequest = <Value>(request: globalThis.IDBRequest<Value>, read: (value: Value) => void) => void
// eslint-disable-next-line no-unused-vars -- Parâmetros do callback que inicia os pedidos.
type StartRequests<Result> = (store: globalThis.IDBObjectStore, observe: ObserveRequest, setResult: (value: Result) => void) => void

function runTransaction<Result>(
  database: globalThis.IDBDatabase, mode: 'readonly' | 'readwrite', start: StartRequests<Result>,
): Promise<Result> {
  return new Promise((resolve, reject) => {
    let transaction: globalThis.IDBTransaction
    try {
      transaction = database.transaction(indexedDbSaveSettings.storeName, mode)
    } catch (cause) {
      reject(indexedDbError(cause, 'transaction-failed'))
      return
    }

    let result: { value: Result } | undefined
    let failure: unknown
    transaction.oncomplete = () => {
      if (failure !== undefined || !result) reject(indexedDbError(failure, 'transaction-failed'))
      else resolve(result.value)
    }
    transaction.onerror = (event) => {
      const target = event.target
      const cause = target && 'error' in target ? target.error : undefined
      // Pedidos que estavam pendentes também notificam AbortError quando outro pedido aborta a transação.
      if (!(cause instanceof globalThis.DOMException && cause.name === 'AbortError')) failure ??= cause ?? undefined
      // O comportamento padrão do IndexedDB aborta a transação após erro de uma solicitação.
    }
    transaction.onabort = () => {
      const cause = failure ?? transaction.error
      reject(indexedDbError(cause, cause ? 'transaction-failed' : 'transaction-aborted'))
    }

    function abort(cause: unknown) {
      failure = cause
      try {
        transaction.abort()
      } catch {
        reject(indexedDbError(cause, 'transaction-failed'))
      }
    }

    const observe: ObserveRequest = (request, read) => {
      request.onsuccess = () => {
        try {
          read(request.result)
        } catch (cause) {
          abort(cause)
        }
      }
    }
    try {
      start(transaction.objectStore(indexedDbSaveSettings.storeName), observe, (value) => { result = { value } })
    } catch (cause) {
      abort(cause)
    }
  })
}

function copyKey(key: SaveKey): SaveKey {
  try {
    return typeof key === 'object' ? globalThis.structuredClone(key) : key
  } catch (cause) {
    throw indexedDbError(cause, 'invalid-key')
  }
}

function contentProblem(diagnostic: SaveFailure): SaveContentProblem {
  return diagnostic.code === 'invalid-envelope' || diagnostic.code === 'invalid-state'
    ? { status: 'invalid', diagnostic }
    : { status: 'incompatible', diagnostic }
}

function inspectRecord(key: SaveKey, value: unknown) {
  const checked = validateSaveEnvelope(value)
  if (!checked.ok) return { ...contentProblem(checked), key }
  if (key !== checked.envelope.id) {
    return {
      status: 'invalid' as const, key,
      diagnostic: {
        ok: false as const, code: 'invalid-envelope' as const, path: '$.id',
        message: 'O ID do envelope diverge da chave física do registro.',
      },
    }
  }
  return { status: 'found' as const, envelope: checked.envelope, warnings: checked.warnings }
}

function listSlots(records: readonly { key: SaveKey; value: unknown }[]): readonly SaveSlot[] {
  const valid: Extract<SaveSlot, { status: 'valid' }>[] = []
  const unusable: Exclude<SaveSlot, { status: 'valid' }>[] = []
  for (const { key, value } of records) {
    const result = inspectRecord(key, value)
    if (result.status !== 'found') {
      unusable.push(result)
      continue
    }
    const { state, ...metadata } = result.envelope
    const country = state.selectedPlayerCountryId === null ? null : state.world.countries[state.selectedPlayerCountryId]
    valid.push({
      ...metadata, status: 'valid', key: metadata.id, schemaVersion: state.schemaVersion,
      seed: state.seed, date: dayToDate(state.day), countryName: country?.name ?? null, warnings: result.warnings,
    })
  }
  valid.sort((left, right) => {
    if (left.updatedAt !== right.updatedAt) return left.updatedAt > right.updatedAt ? -1 : 1
    if (left.id === right.id) return 0
    return left.id < right.id ? -1 : 1
  })
  return [...valid, ...unusable]
}

export function createIndexedDbSaveRepository(options: IndexedDbSaveOptions = {}): SaveRepository {
  const connection = createIndexedDbConnection(options)
  return {
    async list() {
      const records = await connection.withDatabase((database) => runTransaction<{ key: SaveKey; value: unknown }[]>(
        database, 'readonly', (store, observe, setResult) => {
          const records: { key: SaveKey; value: unknown }[] = []
          observe(store.openCursor(), (cursor) => {
            if (!cursor) {
              setResult(records)
              return
            }
            records.push({ key: cursor.primaryKey, value: cursor.value })
            cursor.continue()
          })
        },
      ))
      return listSlots(records)
    },
    async get(key) {
      connection.ensureActive()
      const requestedKey = copyKey(key)
      const value = await connection.withDatabase((database) => runTransaction<unknown>(
        database, 'readonly', (store, observe, setResult) => observe(store.get(requestedKey), setResult),
      ))
      return value === undefined ? { status: 'not-found' } : inspectRecord(requestedKey, value)
    },
    async put(envelope, mode = 'upsert') {
      connection.ensureActive()
      // A validação entrega uma cópia independente antes da abertura assíncrona.
      const checked = validateSaveEnvelope(envelope)
      if (!checked.ok) return contentProblem(checked)
      const saved = checked.envelope
      const expected = typeof mode === 'object' ? { ...mode.replace } : null
      try {
        return await connection.withDatabase((database) => runTransaction<SaveWrite>(
          database, 'readwrite', (store, observe, setResult) => {
            const stored = () => setResult({ status: 'stored' })
            if (mode === 'create') observe(store.add(saved), stored)
            else if (!expected) observe(store.put(saved), stored)
            else observe(store.get(saved.id), (value: unknown) => {
              if (value === undefined) {
                setResult({ status: 'not-found' })
                return
              }
              const previous = inspectRecord(saved.id, value)
              if (previous.status !== 'found') setResult(previous)
              else if (expected.createdAt !== previous.envelope.createdAt || expected.updatedAt !== previous.envelope.updatedAt
                || expected.name !== previous.envelope.name || saved.createdAt !== expected.createdAt || saved.updatedAt < expected.updatedAt) {
                setResult({ status: 'occupied' })
              } else observe(store.put(saved), stored)
            })
          },
        ))
      } catch (error) {
        if (mode === 'create' && error instanceof Error
          && error.cause instanceof globalThis.DOMException && error.cause.name === 'ConstraintError') {
          return { status: 'occupied' }
        }
        throw error
      }
    },
    async delete(key) {
      connection.ensureActive()
      const requestedKey = copyKey(key)
      return connection.withDatabase((database) => runTransaction<'deleted' | 'not-found'>(
        database, 'readwrite', (store, observe, setResult) => {
          observe(store.getKey(requestedKey), (existing) => {
            if (existing === undefined) setResult('not-found')
            else observe(store.delete(requestedKey), () => setResult('deleted'))
          })
        },
      ))
    },
    dispose: connection.dispose,
  }
}
