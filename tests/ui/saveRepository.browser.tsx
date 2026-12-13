import { terminalEvaluations } from '../fixtures/terminalEvaluations.ts'
import type { SaveLookup, SaveStorageErrorCode } from '../../src/application/ports/saveRepository.ts'
import { createSimulationClock } from '../../src/application/clock/simulationClock.ts'
import { createSaveEnvelope, validateSaveEnvelope } from '../../src/application/saves/saveEnvelope.ts'
import type { SaveEnvelope } from '../../src/application/saves/saveEnvelope.ts'
import { createGameSession } from '../../src/application/session/gameSession.ts'
import type { GameSession } from '../../src/application/session/gameSession.ts'
import { completedEconomicMonths, maxGameDay } from '../../src/engine/core/calendar.ts'
import { getEconomicActionAvailability } from '../../src/engine/systems/economicActions.ts'
import { createLocalEngine, restoreLocalEngineFromSave } from '../../src/infrastructure/engine/localEngineAdapter.ts'
import { createIndexedDbSaveRepository, indexedDbSaveSettings } from '../../src/infrastructure/persistence/indexedDbSaveRepository.ts'

const prefix = 'simulador-de-nacoes-test-p1304-'
const { version, storeName, keyPath } = indexedDbSaveSettings
const choose = { type: 'choose-country', countryId: 'country:1' } as const
const createdAt = '2030-01-01T00:00:00.000Z'

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, entry: unknown) =>
    entry && typeof entry === 'object' && !Array.isArray(entry)
      ? Object.fromEntries(Object.entries(entry).sort(([left], [right]) => left < right ? -1 : left === right ? 0 : 1))
      : entry,
  )
}

function assertEqual(left: unknown, right: unknown, message: string) {
  assert(canonical(left) === canonical(right), message)
}

function requestResult<Value>(request: globalThis.IDBRequest<Value>): Promise<Value> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function openFixtureDatabase(databaseName: string, dbVersion: number = version) {
  assert(databaseName.startsWith(prefix), 'O banco não pertence à fixture.')
  const request = globalThis.indexedDB.open(databaseName, dbVersion)
  request.onupgradeneeded = (event) => {
    if (event.oldVersion === 0) request.result.createObjectStore(storeName, { keyPath })
  }
  return requestResult(request)
}

function deleteFixtureDatabase(databaseName: string) {
  assert(databaseName.startsWith(prefix), 'O banco não pertence à fixture.')
  const request = globalThis.indexedDB.deleteDatabase(databaseName)
  return new Promise<void>((resolve, reject) => {
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Uma conexão permaneceu aberta no banco isolado.'))
  })
}

async function insertRaw(databaseName: string, values: readonly unknown[]) {
  const db = await openFixtureDatabase(databaseName)
  try {
    const transaction = db.transaction(storeName, 'readwrite')
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
      const store = transaction.objectStore(storeName)
      for (const value of values) store.put(value)
    })
  } finally {
    db.close()
  }
}

async function readRaw(databaseName: string, id: string | number, dbVersion: number = version): Promise<unknown> {
  const db = await openFixtureDatabase(databaseName, dbVersion)
  try {
    return await requestResult(db.transaction(storeName, 'readonly').objectStore(storeName).get(id))
  } finally {
    db.close()
  }
}

async function expectStorageError(operation: Promise<unknown>, code: SaveStorageErrorCode): Promise<Error> {
  try {
    await operation
  } catch (error) {
    assert(error instanceof Error && 'code' in error && error.code === code, `Esperava ${code}, recebi ${String(error)}.`)
    return error
  }
  throw new Error(`A operação deveria rejeitar com ${code}.`)
}

async function makeSession(seed: string) {
  const local = createLocalEngine(seed)
  assert(local.ok, `Falha de geração da seed ${seed}.`)
  return createGameSession(local.port)
}

async function dispatchDays(session: GameSession, days: number) {
  while (days > 0) {
    const batch = Math.min(days, 31)
    const result = await session.dispatch({ type: 'advance-days', days: batch })
    assert(result.ok && result.daysAdvanced === batch, 'Avanço esperado foi rejeitado.')
    days -= batch
  }
}

async function makeEnvelope(session: GameSession, id: string, updatedAt = createdAt): Promise<SaveEnvelope> {
  const result = createSaveEnvelope(await session.exportState(), { id, name: `Partida ${id}`, createdAt, updatedAt })
  assert(result.ok, 'O envelope da fixture deveria ser válido.')
  return result.envelope
}

function found(result: SaveLookup): SaveEnvelope {
  assert(result.status === 'found', 'Esperava encontrar um save válido.')
  return result.envelope
}

async function continuePair(original: GameSession, envelope: SaveEnvelope) {
  const adapted = restoreLocalEngineFromSave(envelope)
  assert(adapted.ok, 'Falha ao restaurar a porta local.')
  const restored = await createGameSession(adapted.port)
  try {
    assertEqual(restored.getSnapshot(), original.getSnapshot(), 'A data ou projeção restaurada divergiu.')
    assertEqual(await restored.exportState(), await original.exportState(), 'Estado completo divergiu após a leitura.')
    for (const session of [original, restored]) {
      const snapshot = session.getSnapshot()
      assert(snapshot.status === 'ready', 'Sessão restaurada indisponível.')
      if (snapshot.game.selectedPlayerCountryId === null) {
        assert((await session.dispatch(choose)).ok, 'Escolha de nação rejeitada.')
      }
      await dispatchDays(session, 45)
    }
    assertEqual(await restored.exportState(), await original.exportState(), 'Continuação determinística divergiu.')
  } finally {
    restored.dispose()
  }
}

async function fixtureSaves(sessions: GameSession[]) {
  const seeds = ['0', '32', '64', '4']
  const updatedDays = ['01', '03', '03', '02']
  const saves: SaveEnvelope[] = []
  for (const [index, seed] of seeds.entries()) {
    const session = await makeSession(seed)
    sessions.push(session)
    if (seed !== '0') assert((await session.dispatch(choose)).ok, 'Escolha da fixture rejeitada.')
    if (seed === '64') await dispatchDays(session, 1826)
    saves.push(await makeEnvelope(session, `seed-${seed}`, `2030-01-${updatedDays[index]}T00:00:00.000Z`))
  }
  return saves
}

type Put = globalThis.IDBObjectStore['put']

async function withStorePut<Value>(
  databaseName: string,
  // eslint-disable-next-line no-unused-vars -- Parâmetros da instrumentação de uma gravação real.
  instrument: (store: globalThis.IDBObjectStore, native: Put, payload: unknown) => globalThis.IDBRequest<globalThis.IDBValidKey>,
  run: () => Promise<Value>,
): Promise<Value> {
  const prototype = globalThis.IDBObjectStore.prototype
  const put = prototype.put
  prototype.put = function (payload, key) {
    return this.transaction.db.name === databaseName ? instrument(this, put, payload) : put.call(this, payload, key)
  }
  try {
    return await run()
  } finally {
    prototype.put = put
  }
}

async function exerciseBlockedOpening(databaseName: string) {
  const holder = await openFixtureDatabase(databaseName)
  let forceUpgrade = true
  let finish = (error: string | undefined) => { void error }
  const drained = new Promise<string | undefined>((resolve) => { finish = resolve })
  const repository = createIndexedDbSaveRepository({
    databaseName,
    indexedDb: {
      open(name, dbVersion = version) {
        const request = globalThis.indexedDB.open(name, forceUpgrade ? dbVersion + 1 : dbVersion)
        if (forceUpgrade) {
          request.addEventListener('error', () => finish(request.error?.name), { once: true })
          request.addEventListener('success', () => finish(undefined), { once: true })
        }
        return request
      },
    },
  })
  try {
    await expectStorageError(repository.list(), 'open-blocked')
    holder.close()
    assert(await drained === 'AbortError', 'A atualização abandonada deveria ser abortada quando o bloqueio terminasse.')
    // Aguarda o fim do despacho nativo para que o onerror do adaptador libere a abertura.
    await new Promise<void>((resolve) => { globalThis.setTimeout(resolve, 0) })
    forceUpgrade = false
    assert((await repository.list()).length === 0, 'A versão original deveria continuar acessível após o bloqueio.')
  } finally {
    holder.close()
    repository.dispose()
    await deleteFixtureDatabase(databaseName)
  }
}

async function runSuite(databaseName: string) {
  const checks: string[] = []
  function check(condition: unknown, message: string): asserts condition {
    assert(condition, message)
    checks.push(message)
  }
  const sessions: GameSession[] = []
  let databaseOpens = 0
  const first = createIndexedDbSaveRepository({
    databaseName,
    indexedDb: {
      open(name, dbVersion) {
        databaseOpens += 1
        return globalThis.indexedDB.open(name, dbVersion)
      },
    },
  })
  const reopened = createIndexedDbSaveRepository({ databaseName })
  try {
    const [empty, absent] = await Promise.all([first.list(), first.get('ausente')])
    check(empty.length === 0 && absent.status === 'not-found', 'Cria o banco e diferencia leitura de chave ausente.')
    check(databaseOpens === 1, 'Operações iniciais simultâneas compartilham a abertura.')
    const db = await openFixtureDatabase(databaseName)
    try {
      const store = db.transaction(storeName, 'readonly').objectStore(storeName)
      check(db.version === version && db.objectStoreNames.length === 1 && store.keyPath === 'id' && !store.autoIncrement,
        'Cria somente a object store saves com chave primária id.')
    } finally {
      db.close()
    }

    const saves = await fixtureSaves(sessions)
    for (const save of saves) assert((await first.put(save)).status === 'stored', `Falha ao gravar ${save.id}.`)
    const slots = await first.list()
    check(slots.every((slot) => slot.status === 'valid' && !Object.hasOwn(slot, 'state'))
      && slots.map((slot) => slot.key).join() === 'seed-32,seed-64,seed-4,seed-0',
    'Grava quatro envelopes e lista metadados por data e ID, sem carregar geografia para o chamador.')

    const original = found(await first.get('seed-32'))
    assertEqual(original, saves[1], 'O primeiro envelope lido divergiu do gravado.')
    first.dispose()
    check((await expectStorageError(first.list(), 'repository-closed')).name === 'SaveStorageError',
      'Impede operações após o descarte.')

    for (const [index, save] of saves.entries()) {
      const result = await reopened.get(save.id)
      assert(result.status === 'found', 'O save ainda deveria existir após reabrir.')
      await continuePair(sessions[index], result.envelope)
      if (save.state.seed === '4') {
        const slot = slots.find((entry) => entry.key === save.id)
        check(result.warnings.some((warning) => warning.code === 'NO_MATERIAL_POTENTIAL')
          && slot?.status === 'valid' && slot.warnings.some((warning) => warning.code === 'NO_MATERIAL_POTENTIAL'),
        'Mantém o aviso geográfico legítimo da seed 4 na leitura e na listagem.')
      }
      check(true, `Restaura a seed ${save.state.seed} após reabrir e preserva a continuação de 45 dias.`)
    }

    const detached = found(await reopened.get('seed-32'))
    detached.state.world.tiles.pop()
    check(found(await reopened.get('seed-32')).state.world.tiles.length === 768,
      'Uma leitura alterada pelo chamador não modifica as próximas leituras.')

    const toUpdate = { ...original, name: 'Nome confirmado' }
    const writer = createIndexedDbSaveRepository({ databaseName })
    try {
      const mutable = { ...toUpdate }
      const writing = writer.put(mutable)
      mutable.name = 'Mudança do chamador durante a abertura'
      check((await writing).status === 'stored' && found(await reopened.get('seed-32')).name === toUpdate.name,
        'Atualiza pelo mesmo ID usando a cópia validada antes da abertura.')
    } finally {
      writer.dispose()
    }
    const corruptUpdate = { ...toUpdate, state: { ...toUpdate.state, day: -1 } }
    check((await reopened.put(corruptUpdate)).status === 'invalid'
      && found(await reopened.get('seed-32')).name === toUpdate.name, 'Rejeita gravação inválida e mantém o save registrado.')

    let requestSucceeded = false
    const rejected = await withStorePut(databaseName, (store, put, payload) => {
      const request = put.call(store, payload)
      request.addEventListener('success', () => {
        requestSucceeded = true
        store.transaction.abort()
      }, { once: true })
      return request
    }, () => expectStorageError(reopened.put({ ...toUpdate, name: 'Deve reverter' }), 'transaction-aborted'))
    check(requestSucceeded && 'code' in rejected && found(await reopened.get('seed-32')).name === toUpdate.name,
      'Abort real após sucesso do pedido reverte a sobrescrita e preserva o save anterior.')
    const requestFailure = await withStorePut(databaseName, (store, _put, payload) => store.add(payload), () =>
      expectStorageError(reopened.put({ ...toUpdate, name: 'Chave duplicada' }), 'transaction-failed'))
    check(requestFailure.cause instanceof globalThis.DOMException && requestFailure.cause.name === 'ConstraintError'
      && found(await reopened.get('seed-32')).name === toUpdate.name,
    'Erro real do pedido chega ao chamador com a causa original e preserva o registro.')
    const cloneFailure = await withStorePut(databaseName, (store, put) => put.call(store, {
      id: toUpdate.id, unserializable: () => {},
    }), () => expectStorageError(reopened.put(toUpdate), 'clone-failed'))
    check(cloneFailure.cause instanceof globalThis.DOMException && cloneFailure.cause.name === 'DataCloneError'
      && found(await reopened.get('seed-32')).name === toUpdate.name,
    'Erro nativo de cópia ao iniciar a gravação aborta a transação e preserva o registro.')

    const closingWriter = createIndexedDbSaveRepository({ databaseName })
    try {
      const finishing = await withStorePut(databaseName, (store, put, payload) => {
        const request = put.call(store, payload)
        request.addEventListener('success', () => closingWriter.dispose(), { once: true })
        return request
      }, () => closingWriter.put({ ...toUpdate, name: 'Confirmado durante o fechamento' }))
      check(finishing.status === 'stored'
        && found(await reopened.get('seed-32')).name === 'Confirmado durante o fechamento',
      'O descarte deixa uma gravação já iniciada terminar e confirmar pelo evento complete.')
    } finally {
      closingWriter.dispose()
    }

    const incompatible = { ...saves[0], id: 'legado', generatorVersion: 'arquivo-antigo' }
    const corrupt = { id: 42, name: null, state: 'inválido' }
    await insertRaw(databaseName, [incompatible, corrupt])
    const legacyResult = await reopened.get('legado')
    const corruptResult = await reopened.get(42)
    check(legacyResult.status === 'incompatible'
      && legacyResult.diagnostic.code === 'incompatible-generator-version'
      && corruptResult.status === 'invalid' && corruptResult.key === 42,
    'Identifica separadamente o envelope incompatível e o registro corrompido pela chave física.')
    const withDefects = await reopened.list()
    check(withDefects.length === 6 && withDefects.at(-2)?.key === 42 && withDefects.at(-2)?.status === 'invalid'
      && withDefects.at(-1)?.key === 'legado' && withDefects.at(-1)?.status === 'incompatible',
    'Lista também os registros defeituosos, após os slots válidos.')
    assertEqual(await readRaw(databaseName, 'legado'), incompatible, 'O registro incompatível foi alterado.')
    assertEqual(await readRaw(databaseName, 42), corrupt, 'O registro corrompido foi alterado.')
    check(true, 'Leitura e listagem preservam o conteúdo bruto dos registros defeituosos.')

    check(await reopened.delete(42) === 'deleted' && await reopened.delete('legado') === 'deleted',
      'Exclui registros corrompidos e incompatíveis mediante chave explícita.')
    check(await reopened.delete('seed-32') === 'deleted' && await reopened.delete('seed-32') === 'not-found'
      && (await reopened.get('seed-32')).status === 'not-found' && (await reopened.list()).length === 3,
    'Exclui somente o save solicitado e diferencia exclusão repetida.')

    const upgraded = await openFixtureDatabase(databaseName, version + 1)
    upgraded.close()
    check((await expectStorageError(reopened.list(), 'database-version')).cause instanceof globalThis.DOMException,
      'Versionchange libera a conexão e a reabertura relata a versão estrutural maior.')
    assertEqual(await readRaw(databaseName, 'seed-0', version + 1), saves[0], 'A incompatibilidade estrutural alterou o save.')
    check(true, 'A versão incompatível preserva os dados no banco.')

    await exerciseBlockedOpening(databaseName + '-blocked')
    check(true, 'Bloqueio nativo rejeita a abertura, e a atualização abandonada é abortada quando a outra conexão fecha.')
  } finally {
    first.dispose()
    reopened.dispose()
    for (const session of sessions) session.dispose()
    await deleteFixtureDatabase(databaseName)
  }
  return { passed: checks.length, checks }
}

async function abortAfterRequest(
  databaseName: string, method: 'get' | 'openCursor' | 'delete', run: () => Promise<unknown>,
) {
  const prototype = globalThis.IDBObjectStore.prototype
  const original = prototype[method]
  let succeeded = false
  Object.defineProperty(prototype, method, {
    value(this: globalThis.IDBObjectStore, ...args: unknown[]) {
      const request: globalThis.EventTarget = Reflect.apply(original, this, args)
      if (this.transaction.db.name === databaseName) {
        // A fixture espera o repositório instalar seu handler antes de injetar o abort.
        globalThis.queueMicrotask(() => request.addEventListener('success', () => {
          succeeded = true
          this.transaction.abort()
        }, { once: true }))
      }
      return request
    },
  })
  try {
    await expectStorageError(run(), 'transaction-aborted')
    assert(succeeded, `A solicitação ${method} deveria ter sucesso antes do abort.`)
  } finally {
    Object.defineProperty(prototype, method, { value: original })
  }
}

async function auditConnectionLoss(databaseName: string, saved: SaveEnvelope) {
  const opened: globalThis.IDBDatabase[] = []
  const repository = createIndexedDbSaveRepository({
    databaseName,
    indexedDb: {
      open(name, dbVersion) {
        const request = globalThis.indexedDB.open(name, dbVersion)
        request.addEventListener('success', () => opened.push(request.result), { once: true })
        return request
      },
    },
  })
  try {
    assertEqual(found(await repository.get(saved.id)), saved, 'A primeira conexão deveria ler o slot.')
    const connection = opened[0]
    assert(connection, 'A fixture deve capturar a conexão aberta.')
    connection.close()
    await expectStorageError(repository.get(saved.id), 'connection-closed')
    // close() manual não emite o evento de encerramento inesperado.
    connection.dispatchEvent(new globalThis.Event('close'))
    assertEqual(found(await repository.get(saved.id)), saved, 'A reconexão deve ler o mesmo envelope.')
    assert(opened.length === 2, 'A nova tentativa deve abrir uma conexão depois do evento close.')
  } finally {
    repository.dispose()
  }
}

async function auditContinuity(databaseName: string, seed: string) {
  const original = await makeSession(seed)
  let interrupted: GameSession | undefined
  let repository = createIndexedDbSaveRepository({ databaseName })
  try {
    interrupted = await makeSession(seed)
    const id = `continuidade-${seed}`
    assert((await original.dispatch(choose)).ok && (await interrupted.dispatch(choose)).ok, 'Escolha da nação rejeitada.')
    let previousDay = 0
    const boundaries = [730, 1826, 2922, 3652]
    for (const day of boundaries) {
      await dispatchDays(original, day - previousDay)
      await dispatchDays(interrupted, day - previousDay)
      previousDay = day
      if (day === boundaries.at(-1)) break
      const written = await makeEnvelope(interrupted, id)
      assert((await repository.put(written)).status === 'stored', 'A transação não confirmou o save intermediário.')
      interrupted.dispose()
      repository.dispose()
      repository = createIndexedDbSaveRepository({ databaseName })
      const lookup = await repository.get(id)
      const stored = found(lookup)
      if (seed === '4') {
        assert(lookup.status === 'found' && lookup.warnings.some(({ code }) => code === 'NO_MATERIAL_POTENTIAL'),
          'O aviso geográfico legítimo deve sobreviver às restaurações.')
      }
      const restored = restoreLocalEngineFromSave(stored)
      assert(restored.ok, 'O ponto intermediário deveria ser restaurável.')
      interrupted = await createGameSession(restored.port)
      assertEqual(await interrupted.exportState(), await original.exportState(), `Estado divergente no dia ${day}.`)
      assertEqual(interrupted.getSnapshot(), original.getSnapshot(), `Snapshot divergente no dia ${day}.`)
    }
    const state = await interrupted.exportState()
    const snapshot = interrupted.getSnapshot()
    assertEqual(state, await original.exportState(), `Continuidade de dez anos da seed ${seed} divergiu.`)
    assertEqual(snapshot, original.getSnapshot(), `Data ou indicadores da seed ${seed} divergiram.`)
    assert(snapshot.status === 'ready' && state.day === 3652 && state.revision === 121, 'Dia ou revisão final inesperados.')
    assertEqual(snapshot.game.date, { year: 2040, month: 1, day: 1 }, 'A data final deve ser 1º de janeiro de 2040.')
    const bytes = new globalThis.TextEncoder().encode(JSON.stringify(state)).length
    return { seed, day: state.day, revision: state.revision, date: snapshot.game.date, rng: state.rngState, bytes }
  } finally {
    original.dispose()
    interrupted?.dispose()
    repository.dispose()
  }
}

async function runAudit(databaseName: string) {
  const repository = createIndexedDbSaveRepository({ databaseName })
  const session = await makeSession('0')
  try {
    const initial = await makeEnvelope(session, 'original')
    assert((await repository.put(initial, 'create')).status === 'stored', 'O save original deveria ser inserido.')
    const { seed, rngState, world, day, revision, selectedPlayerCountryId, config: { terrain, provinceSize } } = initial.state
    const legacy = {
      ...initial, id: 'p1', rulesVersion: '1',
      state: { schemaVersion: 2, seed, rngState, world, day, revision, selectedPlayerCountryId, config: { terrain, provinceSize } },
    }
    const legacyBalance = { ...initial.state.config.balance, balanceVersion: 1 }
    Reflect.deleteProperty(legacyBalance, 'fiscal')
    const preFiscal = {
      ...initial, id: 'p2-02', rulesVersion: '2',
      state: {
        schemaVersion: 3, seed, rngState, world, day: 60, revision: 3, selectedPlayerCountryId: 'country:1',
        countryNationalStates: initial.state.countryNationalStates, config: { terrain, provinceSize, balance: legacyBalance },
      },
    }
    const incompatibilities = [
      { input: { ...initial, id: 'formato', saveFormatVersion: 99 }, status: 'incompatible', code: 'incompatible-save-format' },
      { input: { ...initial, id: 'motor', engineVersion: 'future' }, status: 'incompatible', code: 'incompatible-engine-version' },
      { input: { ...initial, id: 'gerador', generatorVersion: 'future' }, status: 'incompatible', code: 'incompatible-generator-version' },
      { input: { ...initial, id: 'regras', rulesVersion: 'future' }, status: 'incompatible', code: 'incompatible-rules-version' },
      { input: { ...initial, id: 'schema', state: { ...initial.state, schemaVersion: 99 } }, status: 'incompatible', code: 'incompatible-state-schema' },
      { input: legacy, status: 'incompatible', code: 'incompatible-rules-version' },
      { input: { ...legacy, id: 'schema-p1', rulesVersion: initial.rulesVersion }, status: 'incompatible', code: 'incompatible-state-schema' },
      { input: preFiscal, status: 'incompatible', code: 'incompatible-rules-version' },
      { input: { ...preFiscal, id: 'schema-p2-02', rulesVersion: initial.rulesVersion }, status: 'incompatible', code: 'incompatible-state-schema' },
      { input: { ...initial, id: 'prng', state: { ...initial.state, rngState: { ...initial.state.rngState, version: 99 } } },
        status: 'invalid', code: 'invalid-state', message: 'Algoritmo ou versão do PRNG incompatível.' },
      { input: { ...initial, id: 'dimensao', state: { ...initial.state, world: { ...initial.state.world, width: initial.state.world.width + 1 } } },
        status: 'invalid', code: 'invalid-state' },
      { input: { ...initial, id: 'ausente', state: { ...initial.state, world: { ...initial.state.world, tiles: initial.state.world.tiles.slice(1) } } },
        status: 'invalid', code: 'invalid-state' },
      { input: { ...initial, id: 'repetido',
        state: { ...initial.state, world: { ...initial.state.world, tiles: [initial.state.world.tiles[1], ...initial.state.world.tiles.slice(1)] } } },
        status: 'invalid', code: 'invalid-state' },
    ] as const
    await insertRaw(databaseName, incompatibilities.map(({ input }) => input))
    const listed = await repository.list()
    for (const { input, status, code, ...expected } of incompatibilities) {
      const entry = listed.find(({ key }) => key === input.id)
      const read = await repository.get(input.id)
      assert(entry?.status === status && entry.diagnostic.code === code, `Diagnóstico na lista incorreto para ${input.id}.`)
      assert(read.status === status && read.diagnostic.code === code, `Diagnóstico na leitura incorreto para ${input.id}.`)
      if ('message' in expected) assert(read.diagnostic.message === expected.message, 'A incompatibilidade do PRNG deve ser explícita.')
      assert(!restoreLocalEngineFromSave(input).ok, `A restauração aceitou ${input.id}.`)
      assertEqual(await readRaw(databaseName, input.id), input, 'A consulta alterou o registro bruto.')
    }

    const expected = { name: initial.name, createdAt: initial.createdAt, updatedAt: initial.updatedAt }
    const changed = { ...initial, name: 'Atualizado durante a confirmação', updatedAt: '2030-01-02T00:00:00.000Z' }
    await insertRaw(databaseName, [changed])
    const replacement = { ...initial, name: 'Tentativa', updatedAt: '2030-01-03T00:00:00.000Z' }
    assert((await repository.put(replacement, { replace: expected })).status === 'occupied',
      'A transação deve recusar confirmação obsoleta mesmo com uma data de gravação nova.')
    assertEqual(await readRaw(databaseName, initial.id), changed, 'A confirmação obsoleta alterou o registro.')
    assert((await repository.put(replacement, 'create')).status === 'occupied', 'A colisão de ID deve recusar inserção.')
    assertEqual(await readRaw(databaseName, initial.id), changed, 'Inserção com ID ocupado alterou o registro.')

    const replace = { name: changed.name, createdAt: changed.createdAt, updatedAt: changed.updatedAt }
    assert((await repository.put({ ...replacement, state: { ...initial.state, day: -1 } }, { replace })).status === 'invalid',
      'A sobrescrita inválida deveria ser recusada.')
    assertEqual(await readRaw(databaseName, initial.id), changed, 'O envelope inválido substituiu o anterior.')
    let requestSucceeded = false
    await withStorePut(databaseName, (store, put, payload) => {
      const request = put.call(store, payload)
      request.addEventListener('success', () => {
        requestSucceeded = true
        store.transaction.abort()
      }, { once: true })
      return request
    }, () => expectStorageError(repository.put(replacement, { replace }), 'transaction-aborted'))
    assert(requestSucceeded, 'A sobrescrita deveria ter aceitado o pedido antes de abortar.')
    assertEqual(await readRaw(databaseName, initial.id), changed, 'O abort alterou o conteúdo do envelope anterior.')

    await abortAfterRequest(databaseName, 'get', () => repository.get(initial.id))
    await abortAfterRequest(databaseName, 'openCursor', () => repository.list())
    await abortAfterRequest(databaseName, 'delete', () => repository.delete('formato'))
    assertEqual(found(await repository.get(initial.id)), changed, 'O retry após abort na leitura divergiu.')
    assert((await repository.list()).length === listed.length, 'As transações abortadas alteraram a contagem de slots.')
    assertEqual(await readRaw(databaseName, 'formato'), incompatibilities[0].input, 'A exclusão abortada removeu o slot.')
    assert(await repository.delete('formato') === 'deleted', 'A nova tentativa de exclusão deveria funcionar.')
    assertEqual(await readRaw(databaseName, initial.id), changed, 'A exclusão alterou um slot diferente.')
    await auditConnectionLoss(databaseName, changed)

    assert((await session.dispatch(choose)).ok, 'Escolha de nação na fixture terminal rejeitada.')
    await dispatchDays(session, 30)
    const january = await session.exportState()
    assert(january.lastMonthlyClosing !== null, 'Janeiro deveria ter fechado.')
    for (const governor of Object.values(january.governors)) {
      assert(governor, 'Governante ausente na fixture terminal.')
      governor.lastDecisionMonth = completedEconomicMonths(maxGameDay)
    }
    const terminalState = {
      ...january, decisionJournal: { ...january.decisionJournal, latest: terminalEvaluations(january.governors, maxGameDay) }, day: maxGameDay, revision: 1 + Math.ceil(maxGameDay / 31),
      lastMonthlyClosing: { ...january.lastMonthlyClosing, year: 9999, month: 12 },
    }
    const terminal = createSaveEnvelope(terminalState, { id: 'terminal', name: 'Último dia', createdAt, updatedAt: createdAt })
    assert(terminal.ok && (await repository.put(terminal.envelope, 'create')).status === 'stored', 'Save terminal rejeitado.')
    const terminalPort = restoreLocalEngineFromSave(found(await repository.get('terminal')))
    assert(terminalPort.ok, 'Restauração terminal rejeitada.')
    const loaded = await createGameSession(terminalPort.port)
    let timers = 0
    const clock = createSimulationClock(loaded, {
      now: () => 0,
      schedule: () => { timers += 1; return () => {} },
      isVisible: () => true,
      subscribeVisibility: () => () => {},
    })
    try {
      const snapshot = loaded.getSnapshot()
      assert(snapshot.status === 'ready', 'A sessão terminal deve ficar disponível.')
      assertEqual(snapshot.game.date, { year: 9999, month: 12, day: 31 }, 'Data terminal divergente.')
      clock.resume()
      assert(clock.getSnapshot().status === 'blocked' && timers === 0, 'O relógio terminal não pode agendar avanços.')
      const rejected = await loaded.dispatch({ type: 'advance-days', days: 1 })
      assert(!rejected.ok && rejected.code === 'day-limit-exceeded' && loaded.getSnapshot() === snapshot,
        'O avanço além do limite deve preservar o snapshot e a revisão.')
      assertEqual(await loaded.exportState(), terminalState, 'O avanço rejeitado alterou o estado terminal.')
    } finally {
      clock.dispose()
      loaded.dispose()
    }

    const continuity = []
    for (const seed of ['0', '32', '64', '4']) continuity.push(await auditContinuity(databaseName, seed))
    return {
      phase: 'audit', continuity, rejectedRecords: incompatibilities.length,
      storageAborts: ['sobrescrita', 'leitura', 'listagem', 'exclusão'], recoveredConnection: true, terminal: terminalState.day,
    }
  } finally {
    session.dispose()
    repository.dispose()
    await deleteFixtureDatabase(databaseName)
  }
}

async function persistMonthBoundary(repository: ReturnType<typeof createIndexedDbSaveRepository>, phase: 'prepare' | 'verify') {
  if (phase === 'prepare') {
    const session = await makeSession('0')
    try {
      assert((await session.dispatch(choose)).ok, 'Escolha rejeitada na verificação mensal.')
      await dispatchDays(session, 29)
      assert((await session.dispatch({ type: 'economic-action', actionId: 'policy.stance', payload: { target: 1 } })).ok,
        'Estímulo rejeitado antes do primeiro fechamento.')
      assert((await session.dispatch({ type: 'economic-action', actionId: 'tax.set', payload: { taxRate: 0.29 } })).ok,
        'Tributo rejeitado antes do primeiro fechamento.')
      const before = await makeEnvelope(session, 'antes-fechamento')
      await dispatchDays(session, 1)
      const after = await makeEnvelope(session, 'apos-fechamento')
      assert(before.state.lastMonthlyClosing === null && after.state.lastMonthlyClosing?.month === 1, 'Fronteira mensal incorreta.')
      await dispatchDays(session, 1)
      await dispatchDays(session, 29)
      const active = await makeEnvelope(session, 'politicas-ativas')
      for (const save of [before, after, active]) assert((await repository.put(save)).status === 'stored', 'Falha ao gravar fronteira mensal.')
    } finally {
      session.dispose()
    }
    return
  }

  const before = found(await repository.get('antes-fechamento'))
  const after = found(await repository.get('apos-fechamento'))
  assert(before.state.day === 29 && after.state.day === 30 && after.state.lastMonthlyClosing?.month === 1, 'Registros mensais divergentes.')
  const active = found(await repository.get('politicas-ativas'))
  const early = restoreLocalEngineFromSave(before)
  const closed = restoreLocalEngineFromSave(after)
  const resumed = restoreLocalEngineFromSave(active)
  assert(early.ok && closed.ok && resumed.ok, 'Falha ao restaurar a fronteira do fechamento após recarga.')
  try {
    assertEqual(await early.port.exportState(), before.state, 'O fechamento aconteceu durante a restauração.')
    assert((await early.port.dispatch({ type: 'advance-days', days: 1 })).ok, 'Fechamento rejeitado após restauração.')
    assertEqual(await early.port.exportState(), after.state, 'O fechamento retomado divergiu do original.')
    assertEqual(await closed.port.exportState(), after.state, 'Estado após fechamento alterado durante a restauração.')
    assert((await closed.port.dispatch({ type: 'advance-days', days: 1 })).ok, 'Primeiro dia de fevereiro rejeitado.')
    assertEqual(await closed.port.exportState(), { ...after.state, day: 31, revision: after.state.revision + 1 },
      'Janeiro foi processado novamente no primeiro dia de fevereiro.')
    assertEqual(await resumed.port.exportState(), active.state, 'Políticas foram reaplicadas durante a restauração.')
    assert((await closed.port.dispatch({ type: 'advance-days', days: 29 })).ok, 'Continuidade da partida de controle rejeitada.')
    assertEqual(await closed.port.exportState(), active.state, 'O slot com políticas ativas divergiu do avanço contínuo.')
    const snapshot = await resumed.port.getSnapshot()
    assert(snapshot.governors['country:1'] === undefined, 'IA não deve administrar a nação escolhida.')
    const autonomous = Object.entries(snapshot.governors).filter(([id, governor]) => {
      const actions = snapshot.countryNationalStates[id as `country:${string}`]?.economicPolicy.actions
      return governor?.lastDecisionMonth === 2 && actions && Object.values(actions).some((action) => action.acceptedCount > 0)
    })
    assert(autonomous.length > 0, 'A fixture deve restaurar decisões autônomas já aceitas.')
    assert(snapshot.decisionJournal.records['country:1']?.length === 2, 'Decisões do jogador ausentes após recarga.')
    assert(snapshot.decisionJournal.records['country:5']?.some((record) => record.actor.kind === 'governor'),
      'Decisões de NPC ausentes após recarga.')
    assert(snapshot.decisionJournal.latest['country:5']?.day === 58, 'Última avaliação do NPC ausente após recarga.')
    const policy = snapshot.countryNationalStates['country:1']?.economicPolicy
    assert(policy?.stanceTarget === 1 && policy.stanceEffective === 0.4375, 'A orientação ativa não sobreviveu à recarga.')
    const adjust = { type: 'economic-action', actionId: 'tax.set', payload: { taxRate: 0.30 } } as const
    const remaining = getEconomicActionAvailability(snapshot, adjust)
    assert(!remaining.ok && remaining.code === 'action-cooldown' && remaining.remainingMonths === 1, 'Cooldown não preservado.')
    assert((await resumed.port.dispatch({ type: 'advance-days', days: 29 })).ok, 'Março rejeitado na partida restaurada.')
    assert((await resumed.port.dispatch(adjust)).ok, 'Tributo bloqueado após o terceiro fechamento.')
    const stance = await resumed.port.dispatch({ type: 'economic-action', actionId: 'policy.stance', payload: { target: 0 } })
    assert(!stance.ok && stance.code === 'action-cooldown', 'Cooldown da orientação terminou antes do sexto fechamento.')
  } finally {
    early.port.dispose()
    closed.port.dispose()
    resumed.port.dispose()
  }
}

async function persistAcrossPages(databaseName: string, phase: 'prepare' | 'verify') {
  const repository = createIndexedDbSaveRepository({ databaseName })
  try {
    await persistMonthBoundary(repository, phase)
    if (phase === 'prepare') {
      const session = await makeSession('64')
      try {
        assert((await session.dispatch(choose)).ok, 'Escolha rejeitada.')
        await dispatchDays(session, 1826)
        const envelope = await makeEnvelope(session, 'persistencia')
        assert((await repository.put(envelope)).status === 'stored', 'A gravação para recarga falhou.')
        return { phase, passed: 1, size: JSON.stringify(envelope).length }
      } finally {
        session.dispose()
      }
    }
    const envelope = found(await repository.get('persistencia'))
    const expected = await makeSession('64')
    try {
      assert((await expected.dispatch(choose)).ok, 'Escolha rejeitada.')
      const opening = await expected.exportState()
      await dispatchDays(expected, 1826)
      assertEqual(envelope.state, await expected.exportState(), 'O estado persistido divergiu após reabrir a página.')
      const evolved = envelope.state.countryNationalStates['country:1']
      const original = opening.countryNationalStates['country:1']
      const last = envelope.state.lastMonthlyClosing?.countries['country:1']
      assert(evolved && original && last && evolved.economy.annualRealGdp !== original.economy.annualRealGdp
        && evolved.demography.population !== original.demography.population
        && evolved.social.health !== original.social.health,
      'A recarga precisa preservar indicadores que evoluíram em múltiplos fechamentos.')
      assert(evolved.publicPerception.initialQualityOfLife === original.publicPerception.initialQualityOfLife
        && Number.isFinite(last.evolution.qualityOfLife), 'A recarga precisa preservar a referência inicial e a qualidade realizada.')
      await continuePair(expected, envelope)
      return { phase, passed: 1, day: envelope.state.day, revision: envelope.state.revision }
    } finally {
      expected.dispose()
    }
  } finally {
    repository.dispose()
  }
}

async function measure(baseName: string) {
  const sessions: GameSession[] = []
  const samples: Record<string, number[]> = {}
  const warmups = 5
  const count = 25
  function record(label: string, duration: number, index: number) {
    if (index >= warmups) (samples[label] ??= []).push(duration)
  }
  try {
    const saves = await fixtureSaves(sessions)
    for (let index = 0; index < warmups + count; index += 1) {
      const databaseName = `${baseName}-${index}`
      const fresh = createIndexedDbSaveRepository({ databaseName, indexedDb: timedFactory('openNew') })
      const existing = createIndexedDbSaveRepository({ databaseName, indexedDb: timedFactory('openExisting') })

      function timedFactory(label: string): Pick<globalThis.IDBFactory, 'open'> {
        return {
          open(name, dbVersion) {
            const start = globalThis.performance.now()
            const request = globalThis.indexedDB.open(name, dbVersion)
            request.addEventListener('success', () => record(label, globalThis.performance.now() - start, index), { once: true })
            return request
          },
        }
      }

      async function timed<Result>(label: string, operation: () => Result): Promise<Result> {
        const start = globalThis.performance.now()
        const result = await operation()
        record(label, globalThis.performance.now() - start, index)
        return result
      }

      try {
        const save = saves[index % saves.length]
        const validationStart = globalThis.performance.now()
        assert(validateSaveEnvelope(save).ok, 'O envelope medido deveria ser válido.')
        record('validate', globalThis.performance.now() - validationStart, index)
        assert((await fresh.list()).length === 0, 'O banco da amostra deveria estar vazio.')
        assert((await timed('put', () => fresh.put(save))).status === 'stored', 'Gravação medida falhou.')
        for (const other of saves.filter(({ id }) => id !== save.id)) assert((await fresh.put(other)).status === 'stored', 'Gravação auxiliar falhou.')
        fresh.dispose()
        assert((await existing.list()).length === 4, 'A reabertura deveria encontrar quatro saves.')
        assert((await timed('update', () => existing.put({ ...save, name: 'Atualizado' }))).status === 'stored', 'Atualização medida falhou.')
        assert((await timed('get', () => existing.get(save.id))).status === 'found', 'Leitura medida falhou.')
        assert((await timed('listFour', () => existing.list())).length === 4, 'Listagem medida falhou.')
        assert(await timed('delete', () => existing.delete(save.id)) === 'deleted', 'Exclusão medida falhou.')
      } finally {
        fresh.dispose()
        existing.dispose()
        await deleteFixtureDatabase(databaseName)
      }
    }
  } finally {
    for (const session of sessions) session.dispose()
  }
  const timings = Object.fromEntries(Object.entries(samples).map(([label, values]) => {
    const sorted = [...values].sort((a, b) => a - b)
    const round = (ms: number) => Number(ms.toFixed(3))
    return [label, {
      medianMs: round(sorted[Math.floor(sorted.length / 2)]),
      p95Ms: round(sorted[Math.ceil(sorted.length * 0.95) - 1]),
    }]
  }))
  return { phase: 'measure', count, warmups, timings }
}

export function runSaveRepositoryFixture(token: string | null, phase: string) {
  assert(token && /^[a-z0-9-]{1,60}$/.test(token), 'Informe um identificador de execução para isolar o banco.')
  const baseName = prefix + token
  switch (phase) {
    case 'suite': return runSuite(baseName + '-suite')
    case 'audit': return runAudit(baseName + '-audit')
    case 'prepare':
    case 'verify': return persistAcrossPages(baseName + '-reload', phase)
    case 'measure': return measure(baseName + '-measure')
    case 'cleanup': return deleteFixtureDatabase(baseName + '-reload').then(() => ({ phase, passed: 1 }))
    default: throw new Error('Fase desconhecida da fixture.')
  }
}
