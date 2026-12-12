import { assert, expect, it, vi } from 'vitest'
import { createSimulationClock } from '../../src/application/clock/simulationClock.ts'
import { createGameSession } from '../../src/application/session/gameSession.ts'
import { createSaveCoordinator } from '../../src/application/saves/saveCoordinator.ts'
import type { GameSession } from '../../src/application/session/gameSession.ts'
import { createLocalEngine, restoreLocalEngineFromSave } from '../../src/infrastructure/engine/localEngineAdapter.ts'
import { createGameFlow } from '../../src/ui/gameFlow.ts'
import type { Screen } from '../../src/ui/gameFlow.ts'
import { controlledClock } from './controlledClock.ts'

function setup() {
  const publish = vi.fn((screen: Screen) => screen)
  const dependencies = {
    createLocalEngine: vi.fn(createLocalEngine),
    createGameSession: vi.fn(createGameSession),
    randomSeed: vi.fn(() => '1'),
  }
  const createClock = vi.fn((session: GameSession) => createSimulationClock(session, controlledClock().environment))
  const saves = createSaveCoordinator({
    list: async () => [],
    get: async () => ({ status: 'not-found' }),
    put: async () => ({ status: 'stored' }),
    delete: async () => 'not-found',
    dispose() {},
  }, { createId: () => 'teste', now: () => '2030-01-01T00:00:00.000Z', restore: restoreLocalEngineFromSave })
  const flow = createGameFlow(publish, createClock, saves, dependencies)
  return { flow, publish, dependencies, createClock }
}

function pendingSession() {
  type Resolve = Parameters<ConstructorParameters<typeof Promise<GameSession>>[0]>[0]
  let resolve: Resolve | undefined
  const promise = new Promise<GameSession>((complete) => {
    resolve = complete
  })
  assert(resolve)
  return { promise, resolve }
}

it('navega do menu ao formulário e volta sem criar motor nem seed', () => {
  const { flow, publish, dependencies } = setup()
  flow.openNewGame()
  flow.returnToMenu()
  expect(publish.mock.calls.map(([screen]) => screen)).toEqual([
    { kind: 'new-game', creation: { status: 'idle' } }, { kind: 'menu' },
  ])
  expect(dependencies.createLocalEngine).not.toHaveBeenCalled()
  expect(dependencies.randomSeed).not.toHaveBeenCalled()
})

it('inicializa uma sessão real e preserva espaços, acentos e caixa da seed manual', async () => {
  const { flow, publish, dependencies } = setup()
  const seed = '  ÁGUA  '
  flow.openNewGame()
  await flow.startGame(seed)
  const screen = publish.mock.lastCall?.[0]
  assert(screen?.kind === 'game')
  expect(screen.session.getSnapshot()).toMatchObject({
    status: 'ready', game: { seed, selectedPlayerCountryId: null, revision: 0 },
  })
  expect(dependencies.createLocalEngine).toHaveBeenCalledWith(seed)
  expect(dependencies.randomSeed).not.toHaveBeenCalled()
  flow.dispose()
  expect(screen.session.getSnapshot().status).toBe('disposed')
})

it('rejeita vazio no modo manual e gera uma seed somente ao solicitar o modo aleatório', async () => {
  const { flow, publish, dependencies } = setup()
  flow.openNewGame()
  await flow.startGame('')
  expect(publish.mock.lastCall?.[0]).toMatchObject({ creation: { status: 'failed', error: { kind: 'empty-seed' } } })
  expect(dependencies.createLocalEngine).not.toHaveBeenCalled()
  expect(dependencies.randomSeed).not.toHaveBeenCalled()
  await flow.startGame(undefined)
  const screen = publish.mock.lastCall?.[0]
  assert(screen?.kind === 'game')
  expect(dependencies.randomSeed).toHaveBeenCalledTimes(1)
  expect(screen.session.getSnapshot().game?.seed).toBe('1')
  flow.dispose()
})

it('mantém a seed e a falha do gerador e permite tentar novamente', async () => {
  const { flow, publish, dependencies } = setup()
  const generation = createLocalEngine('0', { provinceSize: { min: 16, max: 1 } })
  assert(!generation.ok)
  dependencies.createLocalEngine.mockReturnValueOnce(generation)
  flow.openNewGame()
  await flow.startGame('0')
  expect(publish.mock.lastCall?.[0]).toEqual({
    kind: 'new-game', creation: { status: 'failed', error: { kind: 'generation', seed: '0', result: generation } },
  })
  expect(dependencies.createGameSession).not.toHaveBeenCalled()
  await flow.startGame('0')
  expect(publish.mock.lastCall?.[0]).toMatchObject({ kind: 'game' })
  flow.dispose()
})

it('mantém a falha inesperada de inicialização no formulário e libera a porta', async () => {
  const { flow, publish, dependencies } = setup()
  const result = createLocalEngine('0')
  assert(result.ok)
  const cause = new Error('Leitura inicial indisponível.')
  vi.spyOn(result.port, 'getSnapshot').mockRejectedValueOnce(cause)
  const dispose = vi.spyOn(result.port, 'dispose')
  dependencies.createLocalEngine.mockReturnValueOnce(result)
  flow.openNewGame()
  await flow.startGame('0')
  expect(publish.mock.lastCall?.[0]).toMatchObject({
    kind: 'new-game', creation: { status: 'failed', error: { kind: 'unexpected', seed: '0', cause: { cause } } },
  })
  expect(dispose).toHaveBeenCalledTimes(1)
  flow.dispose()
})

it('bloqueia uma segunda submissão e a navegação ao menu enquanto a primeira leitura está pendente', async () => {
  const { flow, publish, dependencies } = setup()
  const pending = pendingSession()
  const result = createLocalEngine('0')
  assert(result.ok)
  dependencies.createLocalEngine.mockReturnValueOnce(result)
  dependencies.createGameSession.mockReturnValueOnce(pending.promise)
  flow.openNewGame()
  const first = flow.startGame('0')
  await flow.startGame(undefined)
  flow.returnToMenu()
  expect(publish.mock.lastCall?.[0]).toEqual({ kind: 'new-game', creation: { status: 'creating' } })
  expect(dependencies.createLocalEngine).toHaveBeenCalledTimes(1)
  expect(dependencies.randomSeed).not.toHaveBeenCalled()
  pending.resolve(await createGameSession(result.port))
  await first
  expect(publish.mock.lastCall?.[0]).toMatchObject({ kind: 'game' })
  flow.dispose()
})

it('descarta uma inicialização concluída após a desmontagem sem publicar a partida', async () => {
  const { flow, publish, dependencies, createClock } = setup()
  const pending = pendingSession()
  const result = createLocalEngine('0')
  assert(result.ok)
  dependencies.createLocalEngine.mockReturnValueOnce(result)
  dependencies.createGameSession.mockReturnValueOnce(pending.promise)
  flow.openNewGame()
  const opening = flow.startGame('0')
  flow.dispose()
  flow.dispose()
  const session = await createGameSession(result.port)
  const dispose = vi.spyOn(session, 'dispose')
  pending.resolve(session)
  await opening
  expect(publish.mock.calls.map(([screen]) => screen.kind)).toEqual(['new-game', 'new-game'])
  expect(dispose).toHaveBeenCalledTimes(1)
  expect(createClock).not.toHaveBeenCalled()
  expect(session.getSnapshot().status).toBe('disposed')
})

it('encerra a sessão ao voltar e cria outra sessão independente para a mesma seed', async () => {
  const { flow, publish } = setup()
  flow.openNewGame()
  await flow.startGame('0')
  const first = publish.mock.lastCall?.[0]
  assert(first?.kind === 'game')
  const initial = first.session.getSnapshot().game
  const dispose = vi.spyOn(first.session, 'dispose')
  const disposeClock = vi.spyOn(first.clock, 'dispose')
  first.clock.setSpeed(10)
  flow.requestExit()
  flow.returnToMenu()
  expect(publish.mock.lastCall?.[0]).toEqual({ kind: 'menu' })
  expect(dispose).toHaveBeenCalledTimes(1)
  expect(disposeClock).toHaveBeenCalledTimes(1)
  expect(first.clock.getSnapshot().status).toBe('disposed')
  expect(first.session.getSnapshot().status).toBe('disposed')

  flow.openNewGame()
  await flow.startGame('0')
  const second = publish.mock.lastCall?.[0]
  assert(second?.kind === 'game')
  expect(second.session).not.toBe(first.session)
  expect(second.clock).not.toBe(first.clock)
  expect(second.clock.getSnapshot()).toMatchObject({ status: 'awaiting-country', speed: 1 })
  expect(second.session.getSnapshot().game).toEqual(initial)
  expect(second.session.getSnapshot().game).not.toBe(initial)
  flow.dispose()
  expect(second.session.getSnapshot().status).toBe('disposed')
})

it('libera a sessão se a fábrica do relógio falhar', async () => {
  const { flow, publish, createClock } = setup()
  const cause = new Error('Falha ao preparar o relógio.')
  createClock.mockImplementationOnce((session) => {
    assert(session.getSnapshot().status === 'ready')
    throw cause
  })
  flow.openNewGame()
  await flow.startGame('0')
  expect(createClock.mock.lastCall?.[0].getSnapshot().status).toBe('disposed')
  expect(publish.mock.lastCall?.[0]).toMatchObject({
    kind: 'new-game', creation: { status: 'failed', error: { kind: 'unexpected', cause } },
  })
  flow.dispose()
})
