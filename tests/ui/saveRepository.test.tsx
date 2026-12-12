import { assert, expect, it, vi } from 'vitest'
import { createSaveEnvelope } from '../../src/application/saves/saveEnvelope.ts'
import { createGame } from '../../src/engine/core/game.ts'
import { createIndexedDbSaveRepository, indexedDbSaveSettings } from '../../src/infrastructure/persistence/indexedDbSaveRepository.ts'
import { indexedDbError } from '../../src/infrastructure/persistence/indexedDbStorageError.ts'

function controlledOpening() {
  const request: Partial<globalThis.IDBOpenDBRequest> = {}
  const handle = request as globalThis.IDBOpenDBRequest
  const close = vi.fn()
  return {
    handle, close,
    fail(error: globalThis.DOMException) {
      Object.defineProperty(request, 'error', { value: error })
      request.onerror?.call(handle, new globalThis.Event('error'))
    },
    block() {
      request.onblocked?.call(handle, new globalThis.Event('blocked') as globalThis.IDBVersionChangeEvent)
    },
    finishLate() {
      Object.defineProperty(request, 'result', { value: { close } })
      request.onsuccess?.call(handle, new globalThis.Event('success'))
    },
  }
}

it('reporta IndexedDB indisponível', async () => {
  const repository = createIndexedDbSaveRepository({ indexedDb: null })
  await expect(repository.list()).rejects.toMatchObject({ code: 'storage-unavailable' })
  repository.dispose()
})

it('rejeita conteúdo inválido antes de abrir o banco', async () => {
  const open = vi.fn<globalThis.IDBFactory['open']>()
  const repository = createIndexedDbSaveRepository({ indexedDb: { open } })
  const result = createGame('0')
  assert(result.ok)
  const envelope = createSaveEnvelope(result.engine.exportState(), {
    id: 'unitario', name: 'Gravação inválida', createdAt: '2030-01-01T00:00:00.000Z', updatedAt: '2030-01-01T00:00:00.000Z',
  })
  assert(envelope.ok)
  await expect(repository.put({ ...envelope.envelope, state: { ...envelope.envelope.state, day: -1 } }))
    .resolves.toMatchObject({ status: 'invalid', diagnostic: { code: 'invalid-state', path: '$.state.day' } })
  await expect(repository.put({ ...envelope.envelope, engineVersion: 'anterior' }))
    .resolves.toMatchObject({ status: 'incompatible', diagnostic: { code: 'incompatible-engine-version' } })
  expect(open).not.toHaveBeenCalled()
  repository.dispose()
})

it('compartilha a abertura simultânea e permite outra tentativa após erro assíncrono', async () => {
  const first = controlledOpening()
  const retry = controlledOpening()
  const open = vi.fn<globalThis.IDBFactory['open']>().mockReturnValueOnce(first.handle).mockReturnValueOnce(retry.handle)
  const repository = createIndexedDbSaveRepository({ indexedDb: { open } })
  const list = expect(repository.list()).rejects.toMatchObject({ code: 'open-failed' })
  const get = expect(repository.get('id')).rejects.toMatchObject({ code: 'open-failed' })
  expect(open).toHaveBeenCalledExactlyOnceWith(indexedDbSaveSettings.databaseName, indexedDbSaveSettings.version)
  first.fail(new globalThis.DOMException('Falha temporária', 'UnknownError'))
  await Promise.all([list, get])

  const cause = new globalThis.DOMException('Banco mais recente', 'VersionError')
  const pending = expect(repository.list()).rejects.toMatchObject({ code: 'database-version', cause })
  retry.fail(cause)
  await pending
  expect(open).toHaveBeenCalledTimes(2)
  repository.dispose()
})

it('rejeita bloqueio imediatamente, não enfileira outra abertura e fecha a conexão tardia', async () => {
  const first = controlledOpening()
  const retry = controlledOpening()
  const open = vi.fn<globalThis.IDBFactory['open']>().mockReturnValueOnce(first.handle).mockReturnValueOnce(retry.handle)
  const repository = createIndexedDbSaveRepository({ indexedDb: { open } })
  const pending = expect(repository.list()).rejects.toMatchObject({ code: 'open-blocked' })
  first.block()
  await pending
  await expect(repository.list()).rejects.toMatchObject({ code: 'open-blocked' })
  expect(open).toHaveBeenCalledTimes(1)
  first.finishLate()
  expect(first.close).toHaveBeenCalledTimes(1)

  const reopening = expect(repository.list()).rejects.toMatchObject({ code: 'open-failed' })
  retry.fail(new globalThis.DOMException('Falha de teste', 'UnknownError'))
  await reopening
  expect(open).toHaveBeenCalledTimes(2)
  repository.dispose()
})

it('descarta durante abertura, fecha um sucesso tardio e impede novas operações', async () => {
  const first = controlledOpening()
  const open = vi.fn<globalThis.IDBFactory['open']>().mockReturnValue(first.handle)
  const repository = createIndexedDbSaveRepository({ indexedDb: { open } })
  const pending = expect(repository.list()).rejects.toMatchObject({ code: 'repository-closed' })
  repository.dispose()
  repository.dispose()
  await pending
  first.finishLate()
  expect(first.close).toHaveBeenCalledTimes(1)
  await expect(repository.get('id')).rejects.toMatchObject({ code: 'repository-closed' })
  await expect(repository.delete('id')).rejects.toMatchObject({ code: 'repository-closed' })
  expect(open).toHaveBeenCalledTimes(1)
})

it('limita a espera quando o pedido na fila não recebe blocked nem outro evento', async () => {
  vi.useFakeTimers()
  const first = controlledOpening()
  const retry = controlledOpening()
  const open = vi.fn<globalThis.IDBFactory['open']>().mockReturnValueOnce(first.handle).mockReturnValueOnce(retry.handle)
  const repository = createIndexedDbSaveRepository({ indexedDb: { open } })
  try {
    const pending = expect(repository.list()).rejects.toMatchObject({ code: 'open-timeout' })
    await vi.advanceTimersByTimeAsync(indexedDbSaveSettings.openTimeoutMs)
    await pending
    await expect(repository.list()).rejects.toMatchObject({ code: 'open-timeout' })
    expect(open).toHaveBeenCalledTimes(1)
    first.finishLate()
    expect(first.close).toHaveBeenCalledTimes(1)

    const reopening = expect(repository.list()).rejects.toMatchObject({ code: 'open-failed' })
    retry.fail(new globalThis.DOMException('Falha de teste', 'UnknownError'))
    await reopening
    expect(open).toHaveBeenCalledTimes(2)
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    repository.dispose()
    vi.useRealTimers()
  }
})

it('preserva a causa de erro síncrono ao abrir', async () => {
  const cause = new globalThis.DOMException('Acesso bloqueado', 'SecurityError')
  const repository = createIndexedDbSaveRepository({ indexedDb: { open: () => { throw cause } } })
  await expect(repository.list()).rejects.toMatchObject({ code: 'storage-denied', cause })
  repository.dispose()
})

it.each([
  ['QuotaExceededError', 'quota-exceeded'],
  ['DataCloneError', 'clone-failed'],
  ['InvalidStateError', 'connection-closed'],
  ['AbortError', 'transaction-aborted'],
  ['DataError', 'invalid-key'],
  ['UnknownError', 'transaction-failed'],
] as const)('traduz %s e conserva a causa original', (name, code) => {
  const cause = new globalThis.DOMException('Causa original', name)
  expect(indexedDbError(cause, 'transaction-failed')).toMatchObject({ code, cause })
})
