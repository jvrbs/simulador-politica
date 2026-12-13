import { assert, expect, it, vi } from 'vitest'
import type { EnginePort } from '../../src/application/ports/enginePort.ts'
import { createGameSession } from '../../src/application/session/gameSession.ts'
import { createGame } from '../../src/engine/core/game.ts'
import type { CommandResult, GameCommand } from '../../src/engine/core/game.ts'
import type { GameSnapshot, GameState } from '../../src/engine/model/game.ts'
import { createLocalEngine, restoreLocalEngine } from '../../src/infrastructure/engine/localEngineAdapter.ts'

const chooseFirst: GameCommand = { type: 'choose-country', countryId: 'country:1' }
const chooseSecond: GameCommand = { type: 'choose-country', countryId: 'country:2' }
const unknownCountry: GameCommand = { type: 'choose-country', countryId: 'country:999' }

function localPort(seed = '0') {
  const result = createLocalEngine(seed)
  assert(result.ok)
  return result.port
}

function fixture() {
  const result = createGame('0')
  assert(result.ok)
  const initial = result.engine.getSnapshot()
  const accepted = result.engine.dispatch(chooseFirst)
  assert(accepted.ok)
  return {
    initial, accepted,
    chosen: result.engine.getSnapshot(),
    chosenState: result.engine.exportState(),
  }
}

function fakePort() {
  const states = fixture()
  return {
    ...states,
    port: {
      dispatch: vi.fn<EnginePort['dispatch']>().mockResolvedValue(states.accepted),
      getSnapshot: vi.fn<EnginePort['getSnapshot']>().mockResolvedValue(states.initial),
      exportState: vi.fn<EnginePort['exportState']>().mockResolvedValue(states.chosenState),
      dispose: vi.fn(),
    } satisfies EnginePort,
  }
}

function deferred<T>() {
  type Resolve = Parameters<ConstructorParameters<typeof Promise<T>>[0]>[0]
  let resolve: Resolve | undefined
  const promise = new Promise<T>((complete) => {
    resolve = complete
  })
  assert(resolve)
  return { promise, resolve }
}

it('abre a sessão com o mesmo snapshot inicial protegido do motor local', async () => {
  const port = localPort()
  const initial = await port.getSnapshot()
  const session = await createGameSession(port)
  expect(session.getSnapshot()).toEqual({ status: 'ready', game: initial })
  expect(session.getSnapshot().game).toBe(initial)
  expect(initial.revision).toBe(0)
  expect(initial.selectedPlayerCountryId).toBeNull()
  session.dispose()
})

it('só entrega a sessão depois de obter o snapshot inicial', async () => {
  const { port, initial } = fakePort()
  const pendingSnapshot = deferred<GameSnapshot>()
  port.getSnapshot.mockReturnValueOnce(pendingSnapshot.promise)
  const onReady = vi.fn()
  const opening = createGameSession(port)
  const notified = opening.then(onReady)
  expect(port.getSnapshot).toHaveBeenCalledTimes(1)
  expect(onReady).not.toHaveBeenCalled()
  pendingSnapshot.resolve(initial)
  const session = await opening
  await notified
  expect(onReady).toHaveBeenCalledTimes(1)
  expect(session.getSnapshot().game).toBe(initial)
  session.dispose()
})

it('preserva os diagnósticos do gerador ao criar o adaptador local', () => {
  const config = { provinceSize: { min: 15, max: 5 } }
  const result = createLocalEngine('0', config)
  expect(result).toEqual(createGame('0', config))
  expect(result).toMatchObject({ ok: false, stage: 'provincial', failure: { reason: 'invalid-config' } })
  expect(result).not.toHaveProperty('port')
})

it('descarta a porta se a leitura inicial falhar e preserva a causa', async () => {
  const { port } = fakePort()
  const cause = new Error('Leitura inicial falhou.')
  port.getSnapshot.mockRejectedValueOnce(cause)
  await expect(createGameSession(port)).rejects.toMatchObject({ code: 'session-failed', cause })
  expect(port.dispose).toHaveBeenCalledTimes(1)
})

it('expõe Promises no adaptador e preserva os resultados do motor', async () => {
  const port = localPort()
  const { initial, accepted, chosenState } = fixture()
  const reading = port.getSnapshot()
  expect(reading).toBeInstanceOf(Promise)
  await expect(reading).resolves.toEqual(initial)
  const command = port.dispatch(chooseFirst)
  expect(command).toBeInstanceOf(Promise)
  await expect(command).resolves.toEqual(accepted)
  await expect(port.dispatch(chooseSecond)).resolves.toMatchObject({ ok: false, code: 'country-already-chosen' })
  const exporting = port.exportState()
  expect(exporting).toBeInstanceOf(Promise)
  await expect(exporting).resolves.toEqual(chosenState)
  port.dispose()
})

it('rejeita as três operações do adaptador descartado', async () => {
  const port = localPort()
  port.dispose()
  port.dispose()
  for (const operation of [port.getSnapshot(), port.dispatch(chooseFirst), port.exportState()]) {
    await expect(operation).rejects.toMatchObject({ code: 'engine-disposed' })
  }
})

it('publica a escolha uma vez, preserva os snapshots antigos e mantém a leitura estável', async () => {
  const session = await createGameSession(localPort())
  const before = session.getSnapshot()
  const notified = vi.fn(session.getSnapshot)
  const unsubscribe = session.subscribe(notified)

  expect(session.getSnapshot()).toBe(before)
  expect(notified).not.toHaveBeenCalled()
  await expect(session.dispatch(chooseFirst)).resolves.toEqual({ ok: true, revision: 1, events: [] })
  const selected = session.getSnapshot()
  expect(selected).not.toBe(before)
  expect(selected.game).toMatchObject({ revision: 1, selectedPlayerCountryId: 'country:1' })
  expect(selected.game?.world).toBe(before.game?.world)
  expect(before.game).toMatchObject({ revision: 0, selectedPlayerCountryId: null })
  expect(session.getSnapshot()).toBe(selected)
  expect(notified).toHaveBeenCalledTimes(1)
  expect(notified.mock.results[0].value).toBe(selected)
  unsubscribe()
  session.dispose()
})

it('mantém a projeção após uma rejeição normal ou uma exportação', async () => {
  const session = await createGameSession(localPort())
  const initial = session.getSnapshot()
  const observer = vi.fn()
  session.subscribe(observer)
  await expect(session.dispatch(unknownCountry)).resolves.toMatchObject({
    ok: false, code: 'country-not-found', message: expect.any(String), revision: 0,
  })
  await expect(session.exportState()).resolves.toMatchObject({ revision: 0, selectedPlayerCountryId: null })
  expect(session.getSnapshot()).toBe(initial)
  expect(observer).not.toHaveBeenCalled()
  session.dispose()
})

it('permite cancelar uma inscrição repetidamente e ignora a remoção durante a publicação', async () => {
  const session = await createGameSession(localPort())
  const removed = vi.fn()
  const subscribedLater = vi.fn()
  const canceller = vi.fn(() => {
    unsubscribe()
    unsubscribe()
    if (session.getSnapshot().status === 'ready') session.subscribe(subscribedLater)
  })
  session.subscribe(canceller)
  const unsubscribe = session.subscribe(removed)

  await session.dispatch(chooseFirst)
  expect(canceller).toHaveBeenCalledTimes(1)
  expect(removed).not.toHaveBeenCalled()
  expect(subscribedLater).not.toHaveBeenCalled()
  session.dispose()
  expect(subscribedLater).toHaveBeenCalledTimes(1)
  expect(removed).not.toHaveBeenCalled()
})

it('isola sessões simultâneas com a mesma seed', async () => {
  const first = await createGameSession(localPort())
  const second = await createGameSession(localPort())
  const initialSecond = second.getSnapshot()
  await first.dispatch(chooseFirst)
  expect(second.getSnapshot()).toBe(initialSecond)
  first.dispose()
  await expect(second.dispatch(chooseSecond)).resolves.toMatchObject({ ok: true, revision: 1 })
  expect(second.getSnapshot().game?.selectedPlayerCountryId).toBe('country:2')
  second.dispose()
})

it('executa comandos simultâneos na ordem de chegada e continua após rejeição do motor', async () => {
  const session = await createGameSession(localPort())
  const outcomes = await Promise.all([
    session.dispatch(unknownCountry), session.dispatch(chooseSecond), session.dispatch(chooseFirst),
  ])
  expect(outcomes).toMatchObject([
    { ok: false, code: 'country-not-found', revision: 0 },
    { ok: true, revision: 1 },
    { ok: false, code: 'country-already-chosen', revision: 1 },
  ])
  expect(session.getSnapshot().game?.selectedPlayerCountryId).toBe('country:2')
  session.dispose()
})

it('serializa o comando, leitura, publicação, exportação e comando seguinte', async () => {
  const { port, initial, chosen, accepted, chosenState } = fakePort()
  const command = deferred<CommandResult>()
  const nextSnapshot = deferred<GameSnapshot>()
  const snapshotRequested = deferred<void>()
  const pendingExport = deferred<GameState>()
  const exportRequested = deferred<void>()
  const order: string[] = []
  port.dispatch.mockImplementationOnce(() => {
    order.push('dispatch')
    return command.promise
  }).mockImplementationOnce(async () => {
    order.push('segundo comando')
    return { ok: false, code: 'country-already-chosen', message: 'Escolha definitiva.', revision: 1 }
  })
  port.getSnapshot.mockImplementationOnce(async () => initial).mockImplementationOnce(() => {
    order.push('leitura')
    snapshotRequested.resolve()
    return nextSnapshot.promise
  })
  port.exportState.mockImplementationOnce(() => {
    order.push('exportação')
    exportRequested.resolve()
    return pendingExport.promise
  })
  const session = await createGameSession(port)
  const unsubscribe = session.subscribe(() => { order.push('publicação') })
  const first = session.dispatch(chooseFirst)
  const exported = session.exportState()
  const second = session.dispatch(chooseSecond)

  expect(order).toEqual(['dispatch'])
  command.resolve(accepted)
  await snapshotRequested.promise
  expect(order).toEqual(['dispatch', 'leitura'])
  expect(session.getSnapshot().game).toBe(initial)
  nextSnapshot.resolve(chosen)

  await expect(first).resolves.toEqual(accepted)
  await exportRequested.promise
  expect(order).toEqual(['dispatch', 'leitura', 'publicação', 'exportação'])
  pendingExport.resolve(chosenState)
  await expect(exported).resolves.toMatchObject({ selectedPlayerCountryId: 'country:1', revision: 1 })
  await expect(second).resolves.toMatchObject({ ok: false, code: 'country-already-chosen' })
  expect(order).toEqual(['dispatch', 'leitura', 'publicação', 'exportação', 'segundo comando'])
  unsubscribe()
  session.dispose()
})

it('exporta o dia publicado pelo avanço anterior na fila e preserva a store após rejeição', async () => {
  const session = await createGameSession(localPort())
  const initial = session.getSnapshot()
  const subscriber = vi.fn(session.getSnapshot)
  const unsubscribe = session.subscribe(subscriber)
  const results = await Promise.all([
    session.dispatch(chooseFirst),
    session.dispatch({ type: 'advance-days', days: 31 }),
    session.exportState(),
    session.dispatch({ type: 'advance-days', days: 32 }),
    session.dispatch({ type: 'advance-days', days: 1 }),
    session.exportState(),
  ])

  expect(results).toMatchObject([
    { ok: true, revision: 1 },
    { ok: true, revision: 2, daysAdvanced: 31 },
    { day: 31, revision: 2 },
    { ok: false, code: 'invalid-days', revision: 2 },
    { ok: true, revision: 3, daysAdvanced: 1 },
    { day: 32, revision: 3 },
  ])
  expect(subscriber.mock.results.map((result) => result.value?.game)).toMatchObject([
    { day: 0, date: { year: 2030, month: 1, day: 1 } },
    { day: 31, date: { year: 2030, month: 2, day: 1 } },
    { day: 32, date: { year: 2030, month: 2, day: 2 } },
  ])
  const final = session.getSnapshot()
  expect(final.game?.world).toBe(initial.game?.world)
  await expect(session.dispatch({ type: 'advance-days', days: 0 }))
    .resolves.toMatchObject({ ok: false, code: 'invalid-days', revision: 3 })
  expect(session.getSnapshot()).toBe(final)
  expect(subscriber).toHaveBeenCalledTimes(3)
  unsubscribe()
  session.dispose()
})

it('bloqueia a fila após erro inesperado e publica o último snapshot como falho', async () => {
  const { port, initial } = fakePort()
  const cause = new Error('O adaptador falhou ao executar o comando.')
  port.dispatch.mockRejectedValueOnce(cause)
  const session = await createGameSession(port)
  const observer = vi.fn()
  session.subscribe(observer)
  const before = session.getSnapshot()
  const results = await Promise.allSettled([session.dispatch(chooseFirst), session.exportState()])
  expect(results).toMatchObject([
    { status: 'rejected', reason: { code: 'session-failed', cause } },
    { status: 'rejected', reason: { code: 'session-failed', cause } },
  ])
  expect(session.getSnapshot()).not.toBe(before)
  expect(session.getSnapshot()).toMatchObject({ status: 'failed', message: expect.any(String) })
  expect(session.getSnapshot().game).toBe(initial)
  expect(observer).toHaveBeenCalledTimes(1)
  expect(port.exportState).not.toHaveBeenCalled()
  expect(port.dispose).toHaveBeenCalledTimes(1)
  await expect(session.dispatch(chooseFirst)).rejects.toMatchObject({ code: 'session-failed' })
  session.dispose()
  expect(port.dispose).toHaveBeenCalledTimes(1)
})

it.each(['rejeição', 'salto', 'snapshot', 'exportação'] as const)(
  'interrompe a sessão quando há divergência de revisão na %s',
  async (step) => {
    const { port, initial, chosen, accepted, chosenState } = fakePort()
    port.getSnapshot.mockResolvedValueOnce(initial)
    if (step === 'rejeição') {
      port.dispatch.mockResolvedValueOnce({ ok: false, code: 'country-not-found', message: 'Ausente.', revision: 1 })
    }
    if (step === 'salto') {
      port.dispatch.mockResolvedValueOnce({ ...accepted, revision: 2 })
      port.getSnapshot.mockResolvedValueOnce(Object.freeze({ ...chosen, revision: 2 }))
    }
    if (step === 'exportação') port.exportState.mockResolvedValueOnce(chosenState)
    const session = await createGameSession(port)
    const result = step === 'exportação' ? session.exportState() : session.dispatch(chooseFirst)
    await expect(result).rejects.toMatchObject({ code: 'session-failed', cause: expect.any(Error) })
    expect(session.getSnapshot().status).toBe('failed')
    expect(session.getSnapshot().game).toBe(initial)
    expect(port.dispose).toHaveBeenCalledTimes(1)
    session.dispose()
  },
)

it('preserva a última revisão confirmada se uma operação posterior falhar', async () => {
  const { port, initial, chosen } = fakePort()
  port.getSnapshot.mockResolvedValueOnce(initial).mockResolvedValueOnce(chosen)
  const session = await createGameSession(port)
  await session.dispatch(chooseFirst)
  const confirmed = session.getSnapshot()
  const cause = new Error('Falha na exportação.')
  port.exportState.mockRejectedValueOnce(cause)
  await expect(session.exportState()).rejects.toMatchObject({ code: 'session-failed', cause })
  expect(session.getSnapshot().game).toBe(confirmed.game)
  expect(confirmed.game?.revision).toBe(1)
  session.dispose()
})

it('descarta a sessão uma vez, notifica o encerramento e libera os observadores', async () => {
  const { port } = fakePort()
  const session = await createGameSession(port)
  const observed = vi.fn(session.getSnapshot)
  const unsubscribe = session.subscribe(observed)
  session.dispose()
  const disposed = session.getSnapshot()
  session.dispose()
  unsubscribe()
  const late = vi.fn()
  session.subscribe(late)()

  expect(disposed).toEqual({ status: 'disposed', game: null })
  expect(session.getSnapshot()).toBe(disposed)
  expect(observed).toHaveBeenCalledTimes(1)
  expect(observed.mock.results[0].value).toBe(disposed)
  expect(late).not.toHaveBeenCalled()
  expect(port.dispose).toHaveBeenCalledTimes(1)
  await expect(session.dispatch(chooseFirst)).rejects.toMatchObject({ code: 'session-disposed' })
  await expect(session.exportState()).rejects.toMatchObject({ code: 'session-disposed' })
  expect(port.dispatch).not.toHaveBeenCalled()
  expect(port.exportState).not.toHaveBeenCalled()
})

it('rejeita imediatamente as operações públicas quando descarta com um dispatch pendente', async () => {
  const { port, accepted } = fakePort()
  const command = deferred<CommandResult>()
  port.dispatch.mockReturnValueOnce(command.promise)
  const session = await createGameSession(port)
  const observed = vi.fn()
  session.subscribe(observed)
  const results = Promise.allSettled([session.dispatch(chooseFirst), session.exportState(), session.dispatch(chooseSecond)])
  session.dispose()
  await expect(results).resolves.toMatchObject(
    Array.from({ length: 3 }, () => ({ status: 'rejected', reason: { code: 'session-disposed' } })),
  )
  expect(port.dispatch).toHaveBeenCalledTimes(1)
  expect(port.exportState).not.toHaveBeenCalled()

  command.resolve(accepted)
  await command.promise
  expect(port.getSnapshot).toHaveBeenCalledTimes(1)
  expect(session.getSnapshot().status).toBe('disposed')
  expect(observed).toHaveBeenCalledTimes(1)
})

it('descarta durante a leitura do snapshot e ignora sua conclusão tardia', async () => {
  const { port, initial, chosen } = fakePort()
  const pendingSnapshot = deferred<GameSnapshot>()
  const requested = deferred<void>()
  port.getSnapshot.mockResolvedValueOnce(initial).mockImplementationOnce(() => {
    requested.resolve()
    return pendingSnapshot.promise
  })
  const session = await createGameSession(port)
  const listener = vi.fn(session.getSnapshot)
  session.subscribe(listener)
  const result = Promise.allSettled([session.dispatch(chooseFirst)])
  await requested.promise
  session.dispose()
  await expect(result).resolves.toMatchObject([{ status: 'rejected', reason: { code: 'session-disposed' } }])
  const disposed = session.getSnapshot()
  pendingSnapshot.resolve(chosen)
  await pendingSnapshot.promise
  expect(session.getSnapshot()).toBe(disposed)
  expect(listener).toHaveBeenCalledTimes(1)
  expect(listener.mock.results[0].value).toBe(disposed)
  expect(port.dispose).toHaveBeenCalledTimes(1)
})

it('permite descartar a sessão durante uma notificação', async () => {
  const { port, initial, chosen } = fakePort()
  port.getSnapshot.mockResolvedValueOnce(initial).mockResolvedValueOnce(chosen)
  const session = await createGameSession(port)
  const lastObserver = vi.fn(session.getSnapshot)
  session.subscribe(() => {
    if (session.getSnapshot().status === 'ready') session.dispose()
  })
  session.subscribe(lastObserver)

  await expect(session.dispatch(chooseFirst)).rejects.toMatchObject({ code: 'session-disposed' })
  expect(lastObserver).toHaveBeenCalledTimes(1)
  expect(lastObserver.mock.results[0].value).toEqual({ status: 'disposed', game: null })
  expect(port.dispose).toHaveBeenCalledTimes(1)
})

it('continua notificando quando um observador lança uma exceção', async () => {
  const session = await createGameSession(localPort())
  const report = vi.spyOn(globalThis.console, 'error').mockImplementation(() => {})
  const observer = vi.fn()
  const error = new Error('Falha do observador.')
  const unsubscribe = session.subscribe(() => { throw error })
  session.subscribe(observer)
  try {
    await expect(session.dispatch(chooseFirst)).resolves.toMatchObject({ ok: true })
    expect(session.getSnapshot().status).toBe('ready')
    expect(observer).toHaveBeenCalledTimes(1)
    expect(report).toHaveBeenCalledWith(expect.any(String), error)
  } finally {
    unsubscribe()
    session.dispose()
    report.mockRestore()
  }
})

it('protege a projeção publicada e mantém a exportação independente', async () => {
  const session = await createGameSession(localPort())
  const snapshot = session.getSnapshot()
  assert(snapshot.status === 'ready')
  expect(session).not.toHaveProperty('publish')
  expect(Reflect.set(snapshot, 'status', 'failed')).toBe(false)
  expect(Reflect.set(snapshot, 'game', null)).toBe(false)
  expect(Reflect.set(snapshot.game, 'selectedPlayerCountryId', 'country:2')).toBe(false)
  expect(Reflect.set(snapshot.game.world.tiles[0], 'r', 99)).toBe(false)
  const exported = await session.exportState()
  exported.world.tiles[0].r = 99
  expect(session.getSnapshot()).toBe(snapshot)
  expect(snapshot.game.world.tiles[0].r).toBe(0)
  session.dispose()
})

it('mantém a publicação anterior se um lote falhar no segundo fechamento', async () => {
  const start = fixture()
  const state = { ...start.chosenState, day: 29, revision: 2 }
  const country = state.countryNationalStates['country:8']
  assert(country)
  country.economy.annualRealGdp = 240_000_000
  Object.assign(country.publicFinances, { treasury: Number.MAX_SAFE_INTEGER - 900_000, debt: 0 })
  const local = restoreLocalEngine(state)
  assert(local.ok)
  const session = await createGameSession(local.port)
  try {
    const before = session.getSnapshot().game
    await expect(session.dispatch({ type: 'advance-days', days: 31 })).rejects.toMatchObject({
      code: 'session-failed', cause: expect.any(RangeError),
    })
    expect(session.getSnapshot()).toMatchObject({ status: 'failed' })
    expect(session.getSnapshot().game).toBe(before)
    expect(session.getSnapshot().game).toMatchObject({ day: 29, revision: 2, lastMonthlyClosing: null })
  } finally {
    session.dispose()
  }
})

it('serializa a exportação entre uma ação econômica pendente e o avanço mensal', async () => {
  const session = await createGameSession(localPort())
  try {
    await session.dispatch(chooseFirst)
    const command = session.dispatch({ type: 'economic-action', actionId: 'tax.set', payload: { taxRate: 0.30 } })
    const exporting = session.exportState()
    const month = session.dispatch({ type: 'advance-days', days: 30 })
    await expect(command).resolves.toMatchObject({ ok: true, revision: 2 })
    const saved = await exporting
    expect(saved).toMatchObject({
      day: 0, revision: 2, lastMonthlyClosing: null,
      countryNationalStates: {
        'country:1': {
          publicFinances: { taxRate: 0.30 },
          economicPolicy: { actions: { 'tax.set': { lastAcceptedMonth: 0, acceptedCount: 1 } } },
        },
      },
    })
    await expect(month).resolves.toMatchObject({ ok: true, revision: 3 })
    expect(session.getSnapshot().game?.lastMonthlyClosing?.countries['country:1']?.fiscal.opening.taxRate).toBe(0.30)
    const reopened = restoreLocalEngine(saved)
    assert(reopened.ok)
    try {
      await expect(reopened.port.dispatch({ type: 'economic-action', actionId: 'tax.set', payload: { taxRate: 0.31 } }))
        .resolves.toMatchObject({ ok: false, code: 'action-cooldown', revision: 2 })
    } finally {
      reopened.port.dispose()
    }
  } finally {
    session.dispose()
  }
})
