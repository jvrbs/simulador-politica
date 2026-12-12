import type { SaveStorageError } from '../../application/ports/saveRepository.ts'
import { indexedDbError, storageError } from './indexedDbStorageError.ts'

export const indexedDbSaveSettings = Object.freeze({
  databaseName: 'simulador-de-nacoes',
  version: 1,
  storeName: 'saves',
  keyPath: 'id',
  openTimeoutMs: 5000,
})

export interface IndexedDbSaveOptions {
  readonly databaseName?: string
  readonly indexedDb?: Pick<globalThis.IDBFactory, 'open'> | null
}

export function createIndexedDbConnection({
  databaseName = indexedDbSaveSettings.databaseName, indexedDb,
}: IndexedDbSaveOptions) {
  const { version, storeName, keyPath, openTimeoutMs } = indexedDbSaveSettings
  let database: globalThis.IDBDatabase | undefined
  let opening: {
    readonly promise: Promise<globalThis.IDBDatabase>
    // eslint-disable-next-line no-unused-vars -- Erro da tentativa de abertura cancelada.
    readonly abandon: (error: SaveStorageError) => void
  } | undefined
  let disposed = false

  function ensureActive() {
    if (disposed) throw storageError('repository-closed')
  }

  function startOpening(request: globalThis.IDBOpenDBRequest) {
    let abandoned = false
    let upgradeFailure: SaveStorageError | undefined
    // eslint-disable-next-line no-unused-vars -- Erro da tentativa de abertura cancelada.
    let abandon: (error: SaveStorageError) => void = () => {}
    const promise = new Promise<globalThis.IDBDatabase>((resolve, reject) => {
      // Um pedido na fila atrás de outra abertura bloqueada pode ainda não receber onblocked.
      const deadline = globalThis.setTimeout(() => abandon(storageError('open-timeout')), openTimeoutMs)
      abandon = (error) => {
        globalThis.clearTimeout(deadline)
        abandoned = true
        reject(error)
      }
      // O pedido nativo permanece na fila. Enquanto isso, novos chamadores recebem a mesma rejeição.
      request.onblocked = () => abandon(storageError('open-blocked'))
      request.onupgradeneeded = (event) => {
        if (abandoned) {
          request.transaction?.abort()
          return
        }
        if (event.oldVersion !== 0) return
        try {
          request.result.createObjectStore(storeName, { keyPath })
        } catch (cause) {
          upgradeFailure = indexedDbError(cause, 'open-failed')
          request.transaction?.abort()
        }
      }
      request.onerror = () => {
        globalThis.clearTimeout(deadline)
        opening = undefined
        reject(upgradeFailure ?? indexedDbError(request.error, 'open-failed'))
      }
      request.onsuccess = () => {
        globalThis.clearTimeout(deadline)
        opening = undefined
        const opened = request.result
        if (abandoned) {
          opened.close()
          return
        }
        try {
          if (!opened.objectStoreNames.contains(storeName)) {
            opened.close()
            reject(storageError('database-schema'))
            return
          }
          const store = opened.transaction(storeName, 'readonly').objectStore(storeName)
          if (store.keyPath !== keyPath || store.autoIncrement) {
            opened.close()
            reject(storageError('database-schema'))
            return
          }
        } catch (cause) {
          opened.close()
          reject(indexedDbError(cause, 'open-failed'))
          return
        }
        opened.onversionchange = () => {
          if (database === opened) database = undefined
          opened.close()
        }
        opened.onclose = () => {
          if (database === opened) database = undefined
        }
        database = opened
        resolve(opened)
      }
    })
    opening = { promise, abandon }
    return promise
  }

  async function getDatabase(): Promise<globalThis.IDBDatabase> {
    ensureActive()
    if (database) return database
    if (opening) return opening.promise

    try {
      const factory = indexedDb === undefined ? globalThis.indexedDB : indexedDb
      if (factory) return startOpening(factory.open(databaseName, version))
    } catch (cause) {
      throw indexedDbError(cause, 'open-failed')
    }
    throw storageError('storage-unavailable')
  }

  return {
    ensureActive,
    // eslint-disable-next-line no-unused-vars -- Parâmetro do callback de operação.
    async withDatabase<Result>(run: (connection: globalThis.IDBDatabase) => Promise<Result>): Promise<Result> {
      const opened = await getDatabase()
      ensureActive()
      if (database !== opened) throw storageError('connection-closed')
      return run(opened)
    },
    dispose() {
      if (disposed) return
      disposed = true
      opening?.abandon(storageError('repository-closed'))
      database?.close()
      database = undefined
    },
  }
}
