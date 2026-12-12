import { assert, expect, it, vi } from 'vitest'
import { createSimulationClock } from '../../src/application/clock/simulationClock.ts'
import type { SaveLookup, SaveRepository, SaveWrite, ValidSaveSlot } from '../../src/application/ports/saveRepository.ts'
import { createSaveCoordinator } from '../../src/application/saves/saveCoordinator.ts'
import { createSaveEnvelope } from '../../src/application/saves/saveEnvelope.ts'
import { createGameSession } from '../../src/application/session/gameSession.ts'
import type { GameSession } from '../../src/application/session/gameSession.ts'
import { dayToDate } from '../../src/engine/core/calendar.ts'
import { createLocalEngine, restoreLocalEngineFromSave } from '../../src/infrastructure/engine/localEngineAdapter.ts'
import { createGameFlow } from '../../src/ui/gameFlow.ts'
import { controlledClock } from './controlledClock.ts'

const choose = { type: 'choose-country', countryId: 'country:1' } as const
const createdAt = '2026-12-11T12:00:00.000Z'
const updatedAt = '2026-12-11T14:00:00.000Z'

function deferred<Value>() {
  type Resolve = Parameters<ConstructorParameters<typeof Promise<Value>>[0]>[0]
  let resolve: Resolve | undefined
  const promise = new Promise<Value>((complete) => { resolve = complete })
  assert(resolve)
  return { promise, resolve }
}

function setup() {
  const publish = vi.fn<Parameters<typeof createGameFlow>[0]>()
  const repository = {
    list: vi.fn<SaveRepository['list']>().mockResolvedValue([]),
    get: vi.fn<SaveRepository['get']>().mockResolvedValue({ status: 'not-found' }),
    put: vi.fn<SaveRepository['put']>().mockResolvedValue({ status: 'stored' }),
    delete: vi.fn<SaveRepository['delete']>().mockResolvedValue('deleted'),
    dispose: vi.fn(),
  }
  let id = 0
  const createId = vi.fn(() => `test-${++id}`)
  const now = vi.fn(() => '2026-12-11T15:00:00.000Z')
  const restore = vi.fn(restoreLocalEngineFromSave)
  const time = controlledClock()
  const clockFactory = vi.fn((session: GameSession) => createSimulationClock(session, time.environment))
  const deps = { createGameSession: vi.fn(createGameSession), createLocalEngine: vi.fn(createLocalEngine), randomSeed: () => '0' }
  const flow = createGameFlow(publish, clockFactory, createSaveCoordinator(repository, { createId, now, restore }), deps)

  function screen() {
    return publish.mock.lastCall?.[0]
  }

  function slots() {
    const current = screen()
    if (current?.kind === 'load-game') return current.slots
    assert(current?.kind === 'game' && current.dialog?.kind === 'save')
    return current.dialog.slots
  }

  async function start() {
    flow.openNewGame()
    await flow.startGame('0')
    const current = screen()
    assert(current?.kind === 'game')
    return current
  }

  async function stored(chosen: boolean) {
    const local = createLocalEngine('0')
    assert(local.ok)
    const session = await createGameSession(local.port)
    try {
      if (chosen) {
        assert((await session.dispatch(choose)).ok)
        assert((await session.dispatch({ type: 'advance-days', days: 31 })).ok)
      }
      const save = createSaveEnvelope(await session.exportState(), { id: 'existente', name: 'Original', createdAt, updatedAt })
      assert(save.ok)
      const { state, ...metadata } = save.envelope
      const slot: ValidSaveSlot = {
        ...metadata, status: 'valid', key: metadata.id, schemaVersion: state.schemaVersion, seed: state.seed,
        date: dayToDate(state.day), countryName: chosen ? 'Arraélia' : null, warnings: save.warnings,
      }
      repository.list.mockResolvedValue([slot])
      repository.get.mockResolvedValue({ status: 'found', envelope: save.envelope, warnings: save.warnings })
      return { slot, envelope: save.envelope }
    } finally {
      session.dispose()
    }
  }

  return { flow, screen, slots, start, stored, repository, createId, now, restore, time, clockFactory, deps, publish }
}

it('consulta slots ao abrir carregamento, mostra falha e permite tentar novamente', async () => {
  const { flow, repository, slots } = setup()
  const cause = Object.assign(new Error('detalhe interno'), { code: 'open-timeout' })
  repository.list.mockRejectedValueOnce(cause)
  expect(repository.list).not.toHaveBeenCalled()
  const opening = flow.openLoadGame()
  expect(slots().list.status).toBe('loading')
  await opening
  expect(slots().list).toMatchObject({ status: 'failed', message: expect.stringContaining('demorou') })
  await flow.refreshSlots()
  expect(slots().list).toEqual({ status: 'ready', entries: [] })
  flow.dispose()
})

it('pausa antes da exportação, espera um avanço pendente e confirma apenas após stored', async () => {
  const { flow, repository, screen, slots, start, stored, time, deps } = setup()
  const { slot } = await stored(true)
  const { clock, session } = await start()
  await session.dispatch(choose)
  clock.setSpeed(10)
  clock.resume()
  const found = deps.createLocalEngine.mock.results[0].value
  assert(found?.ok)
  const advance = deferred<void>()
  const putStarted = deferred<void>()
  const commit = deferred<SaveWrite>()
  const dispatch = found.port.dispatch
  const dispatchSpy = vi.spyOn(found.port, 'dispatch').mockImplementationOnce(async (command) => {
    await advance.promise
    return dispatch(command)
  })
  repository.put.mockImplementationOnce(() => {
    putStarted.resolve()
    return commit.promise
  })
  time.fireAfter(350)
  await flow.openSave()
  expect(clock.getSnapshot()).toMatchObject({ status: 'paused', finishingAdvance: true })
  expect(flow.canPlay(session)).toBe(false)
  const exporting = session.exportState
  vi.spyOn(session, 'exportState').mockImplementation(() => {
    expect(clock.getSnapshot().status).toBe('paused')
    return exporting()
  })
  const save = flow.save('Fronteira')
  await flow.save('Duplicada')
  await flow.save(slot.name, slot)
  flow.closeDialog()
  flow.requestExit()
  flow.returnToMenu()
  expect(screen()).toMatchObject({ kind: 'game', dialog: { kind: 'save' } })
  expect(slots()).toMatchObject({ pending: 'saving' })
  expect(repository.put).not.toHaveBeenCalled()
  time.elapse(20_000)
  expect(time.getTimer()).toBeNull()
  advance.resolve()
  await putStarted.promise
  expect(repository.put).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    state: expect.objectContaining({ day: 3, revision: 2, selectedPlayerCountryId: 'country:1' }),
  }), 'create')
  expect(slots().notice).toBeUndefined()
  repository.list.mockRejectedValueOnce(new Error('falha pós-gravação'))
  commit.resolve({ status: 'stored' })
  await save
  expect(slots()).toMatchObject({ notice: { kind: 'success', message: 'Partida “Fronteira” salva.' }, list: { status: 'failed' } })
  flow.closeDialog()
  expect(flow.canPlay(session)).toBe(true)
  expect(clock.getSnapshot().status).toBe('paused')
  expect(time.getTimer()).toBeNull()
  expect(dispatchSpy).toHaveBeenCalledExactlyOnceWith({ type: 'advance-days', days: 3 })
  flow.dispose()
})

it('exporta a escolha que já estava na fila quando o diálogo abriu', async () => {
  const { flow, start, repository, deps } = setup()
  const { session, clock } = await start()
  const adapted = deps.createLocalEngine.mock.results[0].value
  assert(adapted?.ok)
  const barrier = deferred<void>()
  const dispatch = adapted.port.dispatch
  vi.spyOn(adapted.port, 'dispatch').mockImplementationOnce(async (command) => {
    await barrier.promise
    return dispatch(command)
  })
  const choosing = session.dispatch(choose)
  await flow.openSave()
  const saving = flow.save('Escolha pendente')
  expect(flow.canPlay(session)).toBe(false)
  expect(repository.put).not.toHaveBeenCalled()
  barrier.resolve()
  expect((await choosing).ok).toBe(true)
  await saving
  expect(repository.put).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    state: expect.objectContaining({ day: 0, revision: 1, selectedPlayerCountryId: 'country:1' }),
  }), 'create')
  expect(clock.getSnapshot().status).toBe('paused')
  flow.dispose()
})

it('cancela a interface sem gravar e permite dois slots com o mesmo nome e IDs independentes', async () => {
  const { flow, start, repository, slots } = setup()
  const { session } = await start()
  const before = await session.exportState()
  await flow.openSave()
  flow.closeDialog()
  expect(repository.put).not.toHaveBeenCalled()
  await flow.openSave()
  for (const name of ['   ', 'a'.repeat(101)]) {
    await flow.save(name)
    expect(slots().notice).toMatchObject({ kind: 'error', message: expect.stringContaining('nome') })
  }
  expect(repository.put).not.toHaveBeenCalled()
  await flow.save('Mesmo nome')
  await flow.save('Mesmo nome')
  expect(repository.put.mock.calls.map(([envelope, mode]) => [envelope.id, mode])).toEqual([
    ['test-3', 'create'], ['test-4', 'create'],
  ])
  expect(repository.put.mock.calls.map(([envelope]) => envelope.state)).toEqual([before, before])
  expect(await session.exportState()).toEqual(before)
  flow.dispose()
})

it('relata colisão de ID sem trocar a operação para sobrescrita', async () => {
  const { flow, start, repository, slots } = setup()
  await start()
  await flow.openSave()
  repository.put.mockResolvedValueOnce({ status: 'occupied' })
  await flow.save('Colisão')
  expect(repository.put).toHaveBeenCalledExactlyOnceWith(expect.anything(), 'create')
  expect(slots().notice).toMatchObject({ kind: 'error', message: expect.stringContaining('ocupado') })
  flow.dispose()
})

it('preserva ID, criação e atualização anterior quando o relógio real recua', async () => {
  const { flow, start, stored, repository, now, createId } = setup()
  const { slot } = await stored(true)
  const { session } = await start()
  now.mockReturnValue('2026-12-11T10:00:00.000Z')
  await flow.openSave()
  expect(repository.put).not.toHaveBeenCalled()
  await flow.save(slot.name, slot)
  expect(createId).not.toHaveBeenCalled()
  expect(repository.put).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    id: slot.id, createdAt, updatedAt, state: await session.exportState(),
  }), { replace: { name: slot.name, createdAt, updatedAt } })
  flow.dispose()
})

it('rejeita a confirmação antiga quando a listagem ficou desatualizada', async () => {
  const { flow, start, stored, repository, slots } = setup()
  const { slot, envelope } = await stored(true)
  await start()
  await flow.openSave()
  repository.get.mockResolvedValueOnce({
    status: 'found', envelope: { ...envelope, updatedAt: '2026-12-11T14:30:00.000Z' }, warnings: [],
  })

  await flow.save(slot.name, slot)

  expect(slots().notice).toMatchObject({ kind: 'error', message: expect.stringContaining('slot mudou') })
  expect(repository.put).not.toHaveBeenCalled()
  flow.dispose()
})

it('mantém mundo, revisão e RNG quando a transação falha e permite tentar de novo', async () => {
  const { flow, start, repository, slots } = setup()
  const { session } = await start()
  const before = await session.exportState()
  await flow.openSave()
  repository.put.mockRejectedValueOnce(Object.assign(new Error('stack interna'), { code: 'quota-exceeded' }))
  await flow.save('Resultado')
  expect(slots().notice).toMatchObject({ kind: 'error', message: expect.stringContaining('sem espaço') })
  expect(session.getSnapshot().status).toBe('ready')
  expect(await session.exportState()).toEqual(before)
  await flow.save('Resultado')
  expect(slots().notice?.kind).toBe('success')
  flow.dispose()
})

it.each([false, true])('restaura a sessão e o relógio a 1× em partida escolhida=%s', async (chosen) => {
  const { flow, screen, stored, clockFactory, deps } = setup()
  const { slot, envelope } = await stored(chosen)
  await flow.openLoadGame()
  await flow.load(slot)
  const loaded = screen()
  assert(loaded?.kind === 'game')
  expect(await loaded.session.exportState()).toEqual(envelope.state)
  expect(loaded.clock.getSnapshot()).toMatchObject({ status: chosen ? 'paused' : 'awaiting-country', speed: 1 })
  expect(clockFactory).toHaveBeenCalledTimes(1)
  expect(deps.createLocalEngine).not.toHaveBeenCalled()
  flow.dispose()
  expect(loaded.clock.getSnapshot().status).toBe('disposed')
})

it.each([
  { status: 'not-found' },
  { status: 'invalid', key: 'existente', diagnostic: { ok: false, code: 'invalid-envelope', path: '$', message: 'Inválido' } },
  { status: 'incompatible', key: 'existente', diagnostic: {
    ok: false, code: 'incompatible-save-format', path: '$.saveFormatVersion', message: 'Incompatível', expected: 1, actual: 9,
  } },
] satisfies SaveLookup[])('reconsulta um slot que se tornou $status após a listagem', async (lookup) => {
  const { flow, stored, repository, slots, restore } = setup()
  const { slot } = await stored(true)
  await flow.openLoadGame()
  repository.get.mockResolvedValueOnce(lookup)
  await flow.load(slot)
  expect(restore).not.toHaveBeenCalled()
  expect(slots()).toMatchObject({ pending: null, notice: { kind: 'error' } })
  flow.dispose()
})

it('relata falhas da restauração e da abertura da sessão e libera a porta', async () => {
  const { flow, stored, restore, slots } = setup()
  const { slot, envelope } = await stored(true)
  await flow.openLoadGame()
  restore.mockReturnValueOnce({ ok: false, code: 'invalid-state', path: '$.state', message: 'Inconsistente' })
  await flow.load(slot)
  expect(slots().notice?.message).toMatch(/restaurar/)
  const adapted = restoreLocalEngineFromSave(envelope)
  assert(adapted.ok)
  const dispose = vi.spyOn(adapted.port, 'dispose')
  vi.spyOn(adapted.port, 'getSnapshot').mockRejectedValueOnce(new Error('leitura inicial'))
  restore.mockReturnValueOnce(adapted)
  await flow.load(slot)
  expect(dispose).toHaveBeenCalledTimes(1)
  expect(slots().notice?.message).toMatch(/iniciar a sessão/)
  flow.dispose()
})

it('permite tentar leitura e exclusão novamente após falhas de armazenamento', async () => {
  const { flow, stored, repository, slots, restore } = setup()
  const { slot } = await stored(true)
  const transactionError = Object.assign(new Error('abort injetado'), { code: 'transaction-aborted' })
  await flow.openLoadGame()
  repository.get.mockRejectedValueOnce(transactionError)
  await flow.load(slot)
  expect(restore).not.toHaveBeenCalled()
  expect(slots()).toMatchObject({ notice: { kind: 'error', cause: transactionError }, list: { entries: [slot] } })

  repository.delete.mockRejectedValueOnce(transactionError)
  await flow.delete(slot, slot.name)
  expect(slots()).toMatchObject({ notice: { kind: 'error', cause: transactionError }, list: { entries: [slot] } })
  repository.list.mockResolvedValueOnce([])
  await flow.delete(slot, slot.name)
  expect(slots()).toMatchObject({ notice: { kind: 'success' }, list: { entries: [] } })
  flow.dispose()
})

it('bloqueia carregamentos duplicados, cancela navegação pendente e descarta resposta após desmontar', async () => {
  const { flow, stored, repository, screen, restore, publish } = setup()
  const { slot, envelope } = await stored(false)
  const adapted = restoreLocalEngineFromSave(envelope)
  assert(adapted.ok)
  const dispose = vi.spyOn(adapted.port, 'dispose')
  restore.mockReturnValueOnce(adapted)
  const read = deferred<SaveLookup>()
  repository.get.mockReturnValueOnce(read.promise)
  await flow.openLoadGame()
  const loading = flow.load(slot)
  await flow.load(slot)
  flow.returnToMenu()
  expect(screen()).toMatchObject({ kind: 'load-game', slots: { pending: 'loading' } })
  expect(repository.get).toHaveBeenCalledTimes(1)
  const count = publish.mock.calls.length
  flow.dispose()
  read.resolve({ status: 'found', envelope, warnings: [] })
  await loading
  expect(dispose).toHaveBeenCalledTimes(1)
  expect(publish.mock.calls.length).toBe(count)
})

it('ignora uma lista antiga ao voltar e criar outra partida', async () => {
  const { flow, repository, start, screen } = setup()
  const list = deferred<Awaited<ReturnType<SaveRepository['list']>>>()
  repository.list.mockReturnValueOnce(list.promise)
  const opening = flow.openLoadGame()
  flow.returnToMenu()
  const game = await start()
  list.resolve([])
  await opening
  expect(screen()).toBe(game)
  flow.dispose()
})

it('exclui um registro incompatível pela chave física e bloqueia operações simultâneas', async () => {
  const { flow, repository, slots, screen } = setup()
  const bad = {
    key: 41, status: 'incompatible', diagnostic: {
      ok: false, code: 'incompatible-engine-version', path: '$.engineVersion', message: 'Incompatível',
      expected: '0.0.0', actual: '0.1.0',
    },
  } as const
  repository.list.mockResolvedValueOnce([bad])
  await flow.openLoadGame()
  expect(repository.delete).not.toHaveBeenCalled()
  const removal = deferred<'deleted'>()
  repository.delete.mockReturnValueOnce(removal.promise)
  const deleting = flow.delete(bad, 'Registro 41')
  await flow.delete(bad, 'Registro 41')
  flow.returnToMenu()
  expect(screen()).toMatchObject({ kind: 'load-game', slots: { pending: 'deleting' } })
  expect(repository.delete).toHaveBeenCalledExactlyOnceWith(41)
  removal.resolve('deleted')
  await deleting
  expect(slots()).toMatchObject({ notice: { kind: 'success' }, list: { status: 'ready', entries: [] } })
  flow.dispose()
})

it('pede saída explícita, pausa mesmo ao cancelar e mantém a sessão pronta', async () => {
  const { flow, start, screen, repository } = setup()
  const { session, clock } = await start()
  await session.dispatch(choose)
  clock.resume()
  flow.returnToMenu()
  expect(session.getSnapshot().status).toBe('ready')
  flow.requestExit()
  expect(screen()).toMatchObject({ kind: 'game', dialog: { kind: 'exit' } })
  flow.closeDialog()
  expect(clock.getSnapshot().status).toBe('paused')
  expect(session.getSnapshot().status).toBe('ready')
  flow.requestExit()
  flow.returnToMenu()
  expect(screen()).toEqual({ kind: 'menu' })
  expect(session.getSnapshot().status).toBe('disposed')
  expect(repository.put).not.toHaveBeenCalled()
  flow.dispose()
})
