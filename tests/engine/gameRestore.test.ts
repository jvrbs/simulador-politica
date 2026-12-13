import { terminalEvaluations } from '../fixtures/terminalEvaluations.ts'
import { assert, beforeAll, expect, it, vi } from 'vitest'
import { initialBalanceConfig } from '../../src/engine/config/balance.ts'
import { initialTerrainConfig } from '../../src/engine/config/terrain.ts'
import { closeMonth } from '../../src/engine/systems/monthlyClosing.ts'
import { completedEconomicMonths, maxGameDay } from '../../src/engine/core/calendar.ts'
import { createGame, restoreGame } from '../../src/engine/core/game.ts'
import { validateGameState } from '../../src/engine/core/gameStateValidation.ts'
import type { GameState } from '../../src/engine/model/game.ts'
import { restoreRandom } from '../../src/engine/random/random.ts'
import * as territorialStats from '../../src/engine/selectors/countryTerritorialStats.ts'
import * as generation from '../../src/engine/world/generateGeographicWorld.ts'

const choose = { type: 'choose-country', countryId: 'country:1' } as const
let initial: GameState

beforeAll(() => {
  const result = createGame('0')
  assert(result.ok)
  initial = result.engine.exportState()
})

it.each([
  [null, 0, 0],
  ['country:1', 0, 1],
  ['country:1', 31, 2],
] as const)('restaura pelo JSON a escolha %s no dia %i e revisão %i', (countryId, day, revision) => {
  const original = createGame('0')
  assert(original.ok)
  if (countryId) assert(original.engine.dispatch(choose).ok)
  if (day > 0) assert(original.engine.dispatch({ type: 'advance-days', days: day }).ok)

  const exported = original.engine.exportState()
  const restored = restoreGame(JSON.parse(JSON.stringify(exported)))
  assert(restored.ok)
  expect(restored.engine.exportState()).toEqual(exported)
  expect(restored.engine.getSnapshot()).toEqual(original.engine.getSnapshot())
  expect(restored.engine.getSnapshot()).toMatchObject({ day, revision, selectedPlayerCountryId: countryId })
  expect(exported).not.toHaveProperty('date')
  expect(exported).not.toHaveProperty('countryTerritorialStats')

  if (!countryId) {
    expect(restored.engine.dispatch({ type: 'advance-days', days: 1 })).toMatchObject({ ok: false, code: 'country-not-chosen' })
    expect(restored.engine.dispatch(choose)).toMatchObject({ ok: true, revision: 1 })
  } else {
    expect(restored.engine.dispatch(choose)).toMatchObject({ ok: false, code: 'country-already-chosen', revision })
  }
})

it('preserva a seed literal e valida o mundo com a configuração personalizada do estado', () => {
  const seed = '  ÁGUA 雪  '
  const config = {
    terrain: { ...initialTerrainConfig, water: { min: 0.30, target: 0.34, max: 0.3499 } },
    provinceSize: { min: 6, max: 12 },
  }
  const game = createGame(seed, config)
  assert(game.ok, JSON.stringify(game))
  const state = game.engine.exportState()
  const result = restoreGame(JSON.parse(JSON.stringify(state)))
  assert(result.ok)
  expect(result.engine.exportState()).toEqual(state)
  expect(result.engine.exportState().config).toEqual({ ...config, balance: initialBalanceConfig })
  expect(result.engine.getSnapshot().seed).toBe(seed)
  expect(restoreGame({ ...state, config: { ...state.config, terrain: initialTerrainConfig } }))
    .toMatchObject({ ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'WATER_RANGE' })]) })
})

it('reconstrói indicadores uma vez sem gerar geografia nem consumir o PRNG salvo', () => {
  const random = restoreRandom(initial.rngState)
  for (let draw = 0; draw < 37; draw += 1) random.next()
  const rngState = random.getState()
  const created = createGame('0')
  assert(created.ok)
  assert(created.engine.dispatch(choose).ok)
  assert(created.engine.dispatch({ type: 'advance-days', days: 31 }).ok)
  const input = { ...created.engine.exportState(), rngState }
  const next = Array.from({ length: 12 }, () => random.next())

  const generate = vi.spyOn(generation, 'generateGeographicWorld')
  const stats = vi.spyOn(territorialStats, 'getAllCountryTerritorialStats')
  try {
    const restored = restoreGame(input)
    assert(restored.ok)
    expect(generate).not.toHaveBeenCalled()
    const snapshot = restored.engine.getSnapshot()
    expect(snapshot.date).toEqual({ year: 2030, month: 2, day: 1 })
    expect(snapshot.countryTerritorialStats).toEqual(territorialStats.getAllCountryTerritorialStats(initial.world))
    expect(restored.engine.getSnapshot()).toBe(snapshot)
    expect(restored.engine.exportState()).toEqual(input)
    expect(Array.from({ length: 12 }, restoreRandom(restored.engine.exportState().rngState).next)).toEqual(next)
    expect(restored.engine.dispatch({ type: 'advance-days', days: 30 }).ok).toBe(true)
    expect(restored.engine.getSnapshot().countryTerritorialStats).toBe(snapshot.countryTerritorialStats)
    expect(restored.engine.exportState().rngState).toEqual(rngState)
    // Soma a reconstrução do motor à consulta de referência feita pelo teste.
    expect(stats).toHaveBeenCalledTimes(2)
  } finally {
    generate.mockRestore()
    stats.mockRestore()
  }
})

it('mantém motores, entrada e exportações independentes e snapshots imutáveis', () => {
  const input = globalThis.structuredClone(initial)
  const first = restoreGame(input)
  const second = restoreGame(input)
  assert(first.ok && second.ok)
  const firstSnapshot = first.engine.getSnapshot()
  const secondSnapshot = second.engine.getSnapshot()
  expect(firstSnapshot.world).not.toBe(input.world)
  expect(secondSnapshot.world).not.toBe(firstSnapshot.world)
  expect(secondSnapshot.countryTerritorialStats).not.toBe(firstSnapshot.countryTerritorialStats)
  expect(Reflect.set(firstSnapshot.date, 'day', 10)).toBe(false)
  expect(Reflect.set(firstSnapshot.world.tiles[0], 'q', 99)).toBe(false)
  expect(Reflect.set(firstSnapshot.countryTerritorialStats['country:1'] ?? {}, 'area', 0)).toBe(false)

  input.world.tiles[0].q = 999
  input.day = 50
  input.rngState.state = 0
  expect(Reflect.set(input.config.terrain.water, 'target', 0.5)).toBe(true)
  const exportCopy = first.engine.exportState()
  exportCopy.world.tiles.pop()
  exportCopy.rngState.state = 0
  const exportedCountry = exportCopy.world.countries['country:1']
  assert(exportedCountry)
  exportedCountry.name = 'Mudança'
  expect(first.engine.exportState()).toEqual(initial)

  assert(first.engine.dispatch(choose).ok)
  assert(first.engine.dispatch({ type: 'advance-days', days: 5 }).ok)
  expect(firstSnapshot.day).toBe(0)
  expect(first.engine.getSnapshot().day).toBe(5)
  expect(first.engine.getSnapshot().world).toBe(firstSnapshot.world)
  expect(second.engine.getSnapshot()).toBe(secondSnapshot)
  expect(second.engine.exportState()).toEqual(initial)
})

it('restaura o horizonte válido e preserva a revisão e o RNG após rejeitar um avanço', () => {
  const closing = closeMonth(
    { year: 9999, month: 12 }, initial.countryNationalStates,
    territorialStats.getAllCountryTerritorialStats(initial.world), initial.config.balance,
  )
  const governors = { ...initial.governors }
  delete governors[choose.countryId]
  for (const [id, governor] of Object.entries(governors)) {
    assert(governor)
    governors[governor.countryId] = { ...governor, lastDecisionMonth: completedEconomicMonths(maxGameDay) }
    expect(id).toBe(governor.countryId)
  }
  const saved = {
    ...initial, ...closing, day: maxGameDay, revision: 1 + Math.ceil(maxGameDay / 31), selectedPlayerCountryId: choose.countryId,
    governors,
  }
  saved.decisionJournal = { records: {}, latest: terminalEvaluations(saved.governors, maxGameDay) }
  const result = restoreGame(saved)
  assert(result.ok)
  const snapshot = result.engine.getSnapshot()
  expect(snapshot.date).toEqual({ year: 9999, month: 12, day: 31 })
  expect(result.engine.dispatch({ type: 'advance-days', days: 1 })).toMatchObject({ code: 'day-limit-exceeded' })
  expect(result.engine.getSnapshot()).toBe(snapshot)
  expect(result.engine.exportState()).toEqual(saved)
})

it('aceita o aviso geográfico legítimo da seed 4', () => {
  const game = createGame('4')
  assert(game.ok)
  const result = restoreGame(game.engine.exportState())
  assert(result.ok)
  expect(result.warnings).toContainEqual(expect.objectContaining({ code: 'NO_MATERIAL_POTENTIAL' }))
  expect(result.engine.getSnapshot()).toEqual(game.engine.getSnapshot())
})

it('diagnostica um schema antigo mesmo que a estrutura antiga tenha campos diferentes', () => {
  expect(restoreGame({ schemaVersion: 1, seed: '0' })).toMatchObject({
    ok: false, code: 'incompatible-state-schema', path: '$.schemaVersion', expected: 8, actual: 1,
  })
})

it.each([null, [], 1, 'estado', undefined, Symbol('estado'), new Map()])('rejeita raiz que não é um registro de dados (%s)', (input) => {
  expect(restoreGame(input)).toMatchObject({ ok: false, code: 'invalid-state', path: '$' })
})

it.each([
  [{ seed: 0 }, '$.seed'], [{ seed: undefined }, '$.seed'], [{ seed: () => '0' }, '$.seed'],
  [{ schemaVersion: '2' }, '$.schemaVersion'], [{ day: 0.5 }, '$.day'], [{ day: -1 }, '$.day'],
  [{ day: maxGameDay + 1 }, '$.day'], [{ day: -0 }, '$.day'], [{ day: NaN }, '$.day'], [{ day: Infinity }, '$.day'],
  [{ day: 0n }, '$.day'], [{ revision: -1 }, '$.revision'], [{ revision: Number.MAX_SAFE_INTEGER + 1 }, '$.revision'],
  [{ revision: NaN }, '$.revision'], [{ revision: Infinity }, '$.revision'],
  [{ selectedPlayerCountryId: '' }, '$.selectedPlayerCountryId'],
  [{ selectedPlayerCountryId: 'country:999', revision: 1 }, '$.selectedPlayerCountryId'],
  [{ day: 1 }, '$.day'], [{ revision: 1 }, '$.revision'],
  [{ selectedPlayerCountryId: 'country:1' }, '$.revision'],
  [{ selectedPlayerCountryId: 'country:1', day: 0, revision: 2 }, '$.revision'],
  [{ selectedPlayerCountryId: 'country:1', day: 32, revision: 2 }, '$.revision'],
  [{ selectedPlayerCountryId: 'country:1', day: 1, revision: 3 }, '$.revision'],
  [{ date: {} }, '$.date'],
] as const)('rejeita um estado com campo inválido em %s', (overrides, path) => {
  expect(restoreGame({ ...initial, ...overrides })).toMatchObject({ ok: false, code: 'invalid-state', path })
})

it('exige campos próprios e dados enumeráveis e não invoca getters em nenhuma profundidade', () => {
  const { world, ...incomplete } = initial
  expect(restoreGame(incomplete)).toMatchObject({ ok: false, path: '$.world' })
  expect(restoreGame(Object.assign(Object.create({ world }), incomplete))).toMatchObject({ ok: false, path: '$' })
  const nullPrototype: unknown = Object.assign(Object.create(null), initial)
  expect(restoreGame(nullPrototype).ok).toBe(true)
  const getter = vi.fn(() => 0)
  const state = Object.defineProperty({ ...initial }, 'day', { get: getter })
  const tile = Object.defineProperty({ ...world.tiles[0] }, 'q', { get: getter })
  const config = Object.defineProperty({ ...initial.config }, 'terrain', { get: getter })
  expect(restoreGame(state)).toMatchObject({ ok: false, path: '$.day' })
  expect(restoreGame({ ...initial, world: { ...world, tiles: [tile, ...world.tiles.slice(1)] } }))
    .toMatchObject({ ok: false, path: '$.world.tiles.0.q' })
  expect(restoreGame({ ...initial, config })).toMatchObject({ ok: false, path: '$.config.terrain' })
  expect(restoreGame({ ...initial, [Symbol('extra')]: 1 })).toMatchObject({ ok: false, path: '$' })
  expect(restoreGame(Object.defineProperty({ ...initial }, 'revision', { enumerable: false })))
    .toMatchObject({ ok: false, path: '$.revision' })
  expect(getter).not.toHaveBeenCalled()
})

it('rejeita ciclos, arrays esparsos e objetos não serializáveis', () => {
  const cycle = globalThis.structuredClone(initial)
  Object.assign(cycle.world.tiles[0], { self: cycle.world })
  expect(restoreGame(cycle)).toMatchObject({ ok: false, issues: [{ code: 'INVALID_JSON' }] })
  const sparse = globalThis.structuredClone(initial)
  Reflect.deleteProperty(sparse.world.tiles, '3')
  expect(restoreGame(sparse)).toMatchObject({ ok: false, path: '$.world.tiles' })
  const date = { ...initial, world: { ...initial.world, at: new Date(0) } }
  expect(restoreGame(date)).toMatchObject({ ok: false, path: '$.world.at' })
})

it.each([
  [null, '$.config'], [{ ...initialTerrainConfig }, '$.config.width'],
  [{ terrain: { ...initialTerrainConfig, width: Number.MAX_SAFE_INTEGER }, balance: initialBalanceConfig, provinceSize: { min: 5, max: 15 } }, '$.config.terrain'],
  [{ terrain: { ...initialTerrainConfig, water: { min: 0.55, target: 0.4, max: 0.3 } }, balance: initialBalanceConfig, provinceSize: { min: 5, max: 15 } }, '$.config.terrain'],
  [{ terrain: { ...initialTerrainConfig, landTargets: { field: 1, forest: 0, mountain: 0, desert: 0 } }, balance: initialBalanceConfig, provinceSize: { min: 5, max: 15 } }, '$.config.terrain'],
  [{ terrain: initialTerrainConfig, balance: initialBalanceConfig, provinceSize: { min: 15, max: 5 } }, '$.config.provinceSize'],
  [{ terrain: initialTerrainConfig, balance: initialBalanceConfig, provinceSize: { min: 1, max: 65_537 } }, '$.config.provinceSize'],
])('rejeita a configuração inválida %s', (config, path) => {
  expect(restoreGame({ ...initial, config })).toMatchObject({ ok: false, path })
})

it.each([
  { algorithm: 'other', version: 1, state: 0 },
  { algorithm: 'mulberry32', version: 9, state: 0 },
  { algorithm: 'mulberry32', version: 1, state: 2 ** 32 },
  { algorithm: 'mulberry32', version: 1, state: -1 },
  { algorithm: 'mulberry32', version: 1, state: 0.5 },
  { algorithm: 'mulberry32', version: 1, state: -0 },
])('rejeita o estado de PRNG inválido %s', (rngState) => {
  expect(restoreGame({ ...initial, rngState })).toMatchObject({ ok: false, code: 'invalid-state', path: '$.rngState' })
})

it('rejeita corrupção geográfica, apresenta os diagnósticos e deixa o dado original intacto', () => {
  const broken = globalThis.structuredClone(initial)
  const country = broken.world.countries['country:1']
  const province = Object.values(broken.world.provinces)[0]
  assert(country && province)
  country.capitalHexId = 'hex:999999'
  const corruptCapital = globalThis.structuredClone(broken)
  expect(restoreGame(broken)).toMatchObject({
    ok: false, path: '$.world', issues: expect.arrayContaining([expect.objectContaining({ code: 'CAPITAL_MISSING' })]),
  })
  expect(broken).toEqual(corruptCapital)

  province.countryId = 'country:999'
  expect(restoreGame(broken)).toMatchObject({
    ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'UNKNOWN_COUNTRY' })]),
  })
  const tiles = initial.world.tiles.map((tile, i) => i === 0 ? { ...tile, terrain: 'tundra' } : tile)
  expect(restoreGame({ ...initial, world: { ...initial.world, tiles } })).toMatchObject({
    ok: false, issues: expect.arrayContaining([expect.objectContaining({ code: 'UNKNOWN_TERRAIN' })]),
  })
})

it('rejeita campos geográficos extras em vez de descartá-los durante a reconstrução', () => {
  const tiles = initial.world.tiles.map((tile, i) => i === 0 ? { ...tile, visual: true } : tile)
  expect(restoreGame({ ...initial, world: { ...initial.world, tiles } }))
    .toMatchObject({ ok: false, path: '$.world.tiles.0.visual' })
})

it('expõe a validação em runtime com uma cópia independente dos dados recebidos', () => {
  const result = validateGameState(initial)
  assert(result.ok)
  expect(result.state).toEqual(initial)
  expect(result.state.config.terrain.water).not.toBe(initial.config.terrain.water)
  expect(result.state.world.tiles[0]).not.toBe(initial.world.tiles[0])
})
