import { terminalEvaluations } from '../fixtures/terminalEvaluations.ts'
import { assert, expect, it, vi } from 'vitest'
import { createSimulationClock } from '../../src/application/clock/simulationClock.ts'
import { createGameSession } from '../../src/application/session/gameSession.ts'
import { completedEconomicMonths, maxGameDay } from '../../src/engine/core/calendar.ts'
import { createGame, restoreGame } from '../../src/engine/core/game.ts'
import { closeMonth } from '../../src/engine/systems/monthlyClosing.ts'
import { createLocalEngine } from '../../src/infrastructure/engine/localEngineAdapter.ts'
import { controlledClock } from './controlledClock.ts'

function gate() {
  let open = () => {}
  const promise = new Promise<void>((resolve) => { open = resolve })
  return { promise, open }
}

const choose = { type: 'choose-country', countryId: 'country:1' } as const

async function setup(chosen = true) {
  const local = createLocalEngine('0')
  assert(local.ok)
  const port = local.port
  const session = await createGameSession(port)
  const time = controlledClock()
  const unsubscribeSession = vi.fn()
  const originalSubscribe = session.subscribe
  vi.spyOn(session, 'subscribe').mockImplementation((listener) => {
    const unsubscribe = originalSubscribe(listener)
    return () => { unsubscribe(); unsubscribeSession() }
  })
  const clock = createSimulationClock(session, time.environment)
  if (chosen) assert((await session.dispatch(choose)).ok)
  const dispatch = vi.spyOn(session, 'dispatch')

  async function fireAfter(ms: number) {
    time.fireAfter(ms)
    return session.exportState()
  }

  function dispose() {
    clock.dispose()
    session.dispose()
  }

  return { port, session, clock, dispatch, time, fireAfter, dispose, unsubscribeSession }
}

it('bloqueia o início antes da escolha e entra em pausa a 1× após escolher', async () => {
  const { session, clock, time, dispatch, dispose } = await setup(false)
  expect(clock.getSnapshot()).toEqual({ status: 'awaiting-country', speed: 1, finishingAdvance: false })
  expect(session.getSnapshot().game?.date).toEqual({ year: 2030, month: 1, day: 1 })
  clock.resume()
  time.elapse(30_000)
  expect(time.getTimer()).toBeNull()
  expect(dispatch).not.toHaveBeenCalled()

  await session.dispatch(choose)
  expect(clock.getSnapshot()).toMatchObject({ status: 'paused', speed: 1 })
  expect(time.getTimer()).toBeNull()
  expect(session.getSnapshot().game).toMatchObject({ day: 0, revision: 1 })
  dispose()
})

it.each([[1, 1000], [2, 500], [5, 200], [10, 100]] as const)(
  'em %i× usa %i ms por dia e publica o avanço pelo motor real',
  async (speed, interval) => {
    const { session, clock, time, dispatch, fireAfter, dispose } = await setup()
    const initial = await session.exportState()
    const world = session.getSnapshot().game?.world
    clock.setSpeed(speed)
    expect(clock.getSnapshot().status).toBe('paused')
    expect(await session.exportState()).toEqual(initial)
    expect(time.getTimer()).toBeNull()
    clock.resume()
    expect(time.getTimer()?.delayMs).toBe(interval)
    const state = await fireAfter(interval)
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'advance-days', days: 1 })
    expect(state).toEqual({ ...initial, day: 1, revision: 2 })
    expect(session.getSnapshot().game?.date).toEqual({ year: 2030, month: 1, day: 2 })
    expect(session.getSnapshot().game?.world).toBe(world)
    dispose()
  },
)

it('carrega a fração entre medições e lotes sem publicar operações de zero dias', async () => {
  const { clock, time, dispatch, fireAfter, dispose } = await setup()
  clock.resume()
  const running = clock.getSnapshot()
  await fireAfter(500)
  expect(dispatch).not.toHaveBeenCalled()
  expect(time.getTimer()?.delayMs).toBe(500)
  await fireAfter(750)
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'advance-days', days: 1 })
  expect(time.getTimer()?.delayMs).toBe(750)
  await fireAfter(749)
  expect(dispatch).toHaveBeenCalledTimes(1)
  expect(time.getTimer()?.delayMs).toBe(1)
  expect((await fireAfter(1)).day).toBe(2)
  expect(clock.getSnapshot()).toBe(running)
  dispose()
})

it('agrupa dias expirados e limita a um segundo a recuperação do atraso em 10×', async () => {
  const { clock, time, dispatch, fireAfter, dispose } = await setup()
  clock.setSpeed(5)
  clock.resume()
  expect((await fireAfter(400)).day).toBe(2)
  clock.setSpeed(10)
  expect((await fireAfter(40)).day).toBe(2)
  expect((await fireAfter(60_000)).day).toBe(12)
  expect(dispatch.mock.calls).toEqual([
    [{ type: 'advance-days', days: 2 }], [{ type: 'advance-days', days: 10 }],
  ])
  expect(time.getTimer()?.delayMs).toBe(60)
  expect((await fireAfter(60)).day).toBe(13)
  dispose()
})

it('cancela o timer e descarta a fração e o tempo pausado ao retomar', async () => {
  const { clock, time, dispatch, fireAfter, dispose } = await setup()
  clock.resume()
  await fireAfter(900)
  const canceled = time.getTimer()
  clock.pause()
  expect(time.getTimer()).toBeNull()
  expect(time.cancel).toHaveBeenCalledTimes(1)
  time.elapse(9000)
  clock.resume()
  canceled?.run()
  expect(dispatch).not.toHaveBeenCalled()
  expect(time.getTimer()?.delayMs).toBe(1000)
  expect((await fireAfter(1000)).day).toBe(1)
  dispose()
})

it('aplica a nova velocidade somente dali em diante e descarta a fração antiga', async () => {
  const { session, clock, time, dispatch, fireAfter, dispose } = await setup()
  clock.resume()
  await fireAfter(500)
  time.elapse(300)
  const before = session.getSnapshot()
  clock.setSpeed(5)
  expect(session.getSnapshot()).toBe(before)
  expect(time.getTimer()?.delayMs).toBe(200)
  await fireAfter(199)
  expect(dispatch).not.toHaveBeenCalled()
  expect((await fireAfter(1)).day).toBe(1)
  dispose()
})

it('cancela o timer na aba oculta, permanece pausado ao voltar e dispensa recuperação', async () => {
  const { clock, time, dispatch, fireAfter, dispose } = await setup()
  clock.resume()
  await fireAfter(500)
  time.setVisible(false)
  expect(clock.getSnapshot().status).toBe('hidden')
  expect(time.getTimer()).toBeNull()
  clock.resume()
  time.elapse(60_000)
  expect(dispatch).not.toHaveBeenCalled()
  time.setVisible(true)
  expect(clock.getSnapshot().status).toBe('paused')
  expect(time.getTimer()).toBeNull()
  clock.resume()
  expect(time.getTimer()?.delayMs).toBe(1000)
  expect((await fireAfter(1000)).day).toBe(1)
  dispose()
})

it('preserva só a fração existente enquanto aguarda um avanço lento', async () => {
  const { port, session, clock, time, dispatch, fireAfter, dispose } = await setup()
  const original = port.dispatch
  const pending = gate()
  vi.spyOn(port, 'dispatch').mockImplementationOnce(async (command) => {
    await pending.promise
    return original(command)
  })
  clock.setSpeed(5)
  clock.resume()
  time.fireAfter(250)
  expect(time.getTimer()).toBeNull()
  expect(session.getSnapshot().game?.day).toBe(0)
  time.elapse(60_000)
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'advance-days', days: 1 })
  pending.open()
  expect((await session.exportState()).day).toBe(1)
  expect(time.getTimer()?.delayMs).toBe(150)
  expect((await fireAfter(150)).day).toBe(2)
  dispose()
})

it.each(['pause', 'hide', 'resume', 'speed'] as const)(
  'respeita o avanço já enviado ao mudar o controle durante a operação (%s)',
  async (action) => {
    const { port, session, clock, time, dispatch, dispose } = await setup()
    const original = port.dispatch
    const pending = gate()
    vi.spyOn(port, 'dispatch').mockImplementationOnce(async (command) => {
      await pending.promise
      return original(command)
    })
    clock.setSpeed(2)
    clock.resume()
    time.fireAfter(750)

    if (action === 'hide') {
      time.setVisible(false)
      expect(clock.getSnapshot()).toMatchObject({ status: 'hidden', finishingAdvance: true })
      time.setVisible(true)
    } else if (action === 'speed') {
      clock.setSpeed(10)
    } else {
      clock.pause()
      expect(clock.getSnapshot()).toMatchObject({ status: 'paused', finishingAdvance: true })
      if (action === 'resume') clock.resume()
    }

    time.elapse(5000)
    expect(session.getSnapshot().game?.day).toBe(0)
    expect(time.getTimer()).toBeNull()
    expect(dispatch).toHaveBeenCalledTimes(1)
    pending.open()
    expect((await session.exportState()).day).toBe(1)
    expect(clock.getSnapshot().finishingAdvance).toBe(false)

    if (action === 'resume') expect(time.getTimer()?.delayMs).toBe(500)
    else if (action === 'speed') expect(time.getTimer()?.delayMs).toBe(100)
    else {
      expect(clock.getSnapshot().status).toBe('paused')
      expect(time.getTimer()).toBeNull()
    }
    dispose()
  },
)

it.each(['day-limit-exceeded', 'country-not-chosen', 'invalid-days'] as const)(
  'bloqueia novos avanços após a rejeição %s',
  async (code) => {
    const { port, session, clock, time, dispatch, fireAfter, dispose } = await setup()
    const snapshot = session.getSnapshot()
    vi.spyOn(port, 'dispatch').mockResolvedValueOnce({ ok: false, code, message: 'Avanço indisponível.', revision: 1 })
    clock.resume()
    await fireAfter(1000)
    expect(clock.getSnapshot()).toMatchObject({ status: 'blocked', message: 'Avanço indisponível.' })
    expect(session.getSnapshot()).toBe(snapshot)
    clock.resume()
    expect(time.getTimer()).toBeNull()
    expect(dispatch).toHaveBeenCalledTimes(1)
    dispose()
  },
)

it('limita o lote aos dias restantes, publica 31/12/9999 e para sem nova tentativa', async () => {
  const game = createGame('0')
  assert(game.ok)
  assert(game.engine.dispatch(choose).ok)
  const opening = game.engine.exportState()
  const november = closeMonth({ year: 9999, month: 11 }, opening.countryNationalStates,
    game.engine.getSnapshot().countryTerritorialStats, opening.config.balance)
  const day = maxGameDay - 2
  for (const governor of Object.values(opening.governors)) {
    assert(governor)
    governor.lastDecisionMonth = completedEconomicMonths(day)
  }
  opening.decisionJournal.latest = terminalEvaluations(opening.governors, day)
  const restored = restoreGame({ ...opening, ...november, day, revision: 1 + Math.ceil(day / 31) })
  assert(restored.ok)
  const { engine } = restored
  const dispatch = vi.fn(async (command: unknown) => engine.dispatch(command))
  const session = await createGameSession({
    dispatch,
    getSnapshot: async () => engine.getSnapshot(),
    exportState: async () => engine.exportState(),
    dispose() {},
  })
  const time = controlledClock()
  const clock = createSimulationClock(session, time.environment)
  clock.setSpeed(10)
  clock.resume()
  time.fireAfter(1000)
  await session.exportState()
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'advance-days', days: 2 })
  expect(session.getSnapshot().game?.date).toEqual({ year: 9999, month: 12, day: 31 })
  expect(clock.getSnapshot()).toMatchObject({ status: 'blocked', message: expect.stringContaining('último dia') })
  clock.resume()
  expect(time.getTimer()).toBeNull()
  clock.dispose()
  session.dispose()
})

it('interrompe a execução em falha inesperada da sessão e preserva o último snapshot confirmado', async () => {
  const { port, session, clock, time, dispose } = await setup()
  const previous = session.getSnapshot().game
  vi.spyOn(port, 'dispatch').mockRejectedValueOnce(new Error('Falha do adaptador.'))
  clock.resume()
  time.fireAfter(1000)
  await expect(session.exportState()).rejects.toMatchObject({ code: 'session-failed' })
  expect(session.getSnapshot()).toMatchObject({ status: 'failed' })
  expect(session.getSnapshot().game).toBe(previous)
  expect(clock.getSnapshot()).toMatchObject({ status: 'blocked', message: expect.stringContaining('sessão') })
  expect(time.getTimer()).toBeNull()
  dispose()
})

it('remove timer e inscrições no descarte idempotente e ignora callbacks antigos', async () => {
  const { session, clock, time, dispatch, dispose, unsubscribeSession } = await setup()
  const observed = vi.fn()
  const unsubscribe = clock.subscribe(observed)
  const keep = clock.subscribe(observed)
  clock.resume()
  expect(observed).toHaveBeenCalledTimes(2)
  unsubscribe()
  unsubscribe()
  const scheduled = time.getTimer()
  clock.dispose()
  clock.dispose()
  keep()
  scheduled?.run()
  time.setVisible(false)
  clock.resume()
  expect(dispatch).not.toHaveBeenCalled()
  expect(time.getTimer()).toBeNull()
  expect(time.cancel).toHaveBeenCalledTimes(1)
  expect(time.unsubscribeVisibility).toHaveBeenCalledTimes(1)
  expect(unsubscribeSession).toHaveBeenCalledTimes(1)
  expect(clock.getSnapshot().status).toBe('disposed')
  expect(session.getSnapshot().status).toBe('ready')
  expect(observed).toHaveBeenCalledTimes(3)
  dispose()
})

it.each(['clock', 'session'] as const)('ignora a conclusão tardia após descartar %s', async (target) => {
  const { port, session, clock, time, dispatch, dispose } = await setup()
  const pending = gate()
  const original = port.dispatch
  vi.spyOn(port, 'dispatch').mockImplementationOnce(async (command) => {
    await pending.promise
    return original(command)
  })
  clock.resume()
  time.fireAfter(1000)
  if (target === 'clock') clock.dispose()
  else session.dispose()
  const snapshot = clock.getSnapshot()
  expect(snapshot.status).toBe('disposed')
  pending.open()
  if (target === 'clock') expect((await session.exportState()).day).toBe(1)
  else await expect(session.exportState()).rejects.toMatchObject({ code: 'session-disposed' })
  expect(clock.getSnapshot()).toBe(snapshot)
  expect(time.getTimer()).toBeNull()
  expect(dispatch).toHaveBeenCalledTimes(1)
  dispose()
})

it('mantém o cooldown econômico durante a pausa mesmo após meses de tempo do agendador', async () => {
  const { session, clock, time, dispose } = await setup()
  try {
    assert((await session.dispatch({ type: 'economic-action', actionId: 'tax.set', payload: { taxRate: 0.30 } })).ok)
    const before = session.getSnapshot()
    expect(clock.getSnapshot().status).toBe('paused')
    time.elapse(180 * 24 * 60 * 60 * 1_000)
    expect(time.getTimer()).toBeNull()
    await expect(session.dispatch({ type: 'economic-action', actionId: 'tax.set', payload: { taxRate: 0.31 } }))
      .resolves.toMatchObject({ ok: false, code: 'action-cooldown', remainingMonths: 3, revision: 2 })
    expect(session.getSnapshot()).toBe(before)
  } finally {
    dispose()
  }
})
