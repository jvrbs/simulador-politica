import { assert, expect, it, vi } from 'vitest'
import { initialBalanceConfig } from '../../src/engine/config/balance.ts'
import { initialProvinceSize, initialTerrainConfig } from '../../src/engine/config/terrain.ts'
import { initialWorldConfig } from '../../src/engine/config/world.ts'
import { createGame } from '../../src/engine/core/game.ts'
import type { GameCommand } from '../../src/engine/core/game.ts'
import type { GameConfig } from '../../src/engine/model/game.ts'
import { createRandom } from '../../src/engine/random/random.ts'
import { getAllCountryTerritorialStats, getCountryTerritorialStats } from '../../src/engine/selectors/countryTerritorialStats.ts'
import { generateGeographicWorld } from '../../src/engine/world/generateGeographicWorld.ts'
import * as validation from '../../src/engine/world/validateWorld.ts'

const chooseFirst: GameCommand = { type: 'choose-country', countryId: 'country:1' }
const chooseSecond: GameCommand = { type: 'choose-country', countryId: 'country:2' }

function newGame(seed = '0', config?: Partial<GameConfig>) {
  const result = createGame(seed, config)
  assert(result.ok, JSON.stringify(result))
  return result.engine
}

it('cria uma partida validada, sem país escolhido e com revisão zero', () => {
  // Esta seed usa regeneração territorial no perfil padrão.
  const seed = '33'
  const engine = newGame(seed)
  const state = engine.exportState()
  expect(state).toMatchObject({
    schemaVersion: 8,
    seed,
    config: { terrain: initialTerrainConfig, provinceSize: initialProvinceSize, balance: initialBalanceConfig },
    day: 0,
    revision: 0,
    selectedPlayerCountryId: null,
  })
  const generated = generateGeographicWorld(seed)
  assert(generated.ok)
  expect(generated.terrain.generation.seed).not.toBe(seed)
  expect(state.world).toEqual(generated.world)
  expect(validation.validateWorld(state.world, state.config.terrain, state.config.provinceSize).ok).toBe(true)
  expect(engine.getSnapshot()).toMatchObject({
    seed, day: 0, date: { year: 2030, month: 1, day: 1 }, revision: 0, selectedPlayerCountryId: null,
  })
})

it('reproduz exatamente a partida com a mesma seed, parâmetros e comandos', () => {
  const config = {
    terrain: { ...initialTerrainConfig, water: { ...initialTerrainConfig.water, target: 0.35 } },
    provinceSize: { min: 6, max: 12 },
  }
  const first = newGame('0', config)
  const second = newGame('0', config)
  const geographic = generateGeographicWorld('0', config.terrain, config.provinceSize)
  assert(geographic.ok)
  expect(first.exportState().config).toEqual({ ...config, balance: initialBalanceConfig })
  expect(first.exportState().world).toEqual(geographic.world)
  expect(JSON.stringify(first.exportState())).toBe(JSON.stringify(second.exportState()))
  expect(first.getSnapshot()).toEqual(second.getSnapshot())
  expect(first.dispatch(chooseFirst)).toEqual(second.dispatch(chooseFirst))
  expect(JSON.stringify(first.exportState())).toBe(JSON.stringify(second.exportState()))
})

it('isola instâncias criadas com a mesma seed', () => {
  const first = newGame()
  const second = newGame()
  const original = second.getSnapshot()
  expect(first.getSnapshot().world).not.toBe(original.world)
  expect(first.getSnapshot().countryTerritorialStats).not.toBe(original.countryTerritorialStats)
  expect(first.dispatch(chooseFirst).ok).toBe(true)
  expect(second.getSnapshot()).toBe(original)
  expect(second.dispatch(chooseSecond).ok).toBe(true)
  expect(first.getSnapshot().selectedPlayerCountryId).toBe('country:1')
  expect(second.getSnapshot().selectedPlayerCountryId).toBe('country:2')
})

it('retorna a falha territorial e os diagnósticos de configuração do gerador', () => {
  const terrain = { ...initialTerrainConfig, width: 0 }
  const failure = createGame('0', { terrain })
  expect(failure).toEqual(generateGeographicWorld('0', terrain))
  expect(failure).toMatchObject({
    ok: false, stage: 'territorial',
    failure: { seed: '0', reason: 'invalid-config', batches: [{ failure: { message: expect.any(String) } }] },
  })
  expect(failure).not.toHaveProperty('engine')
})

it('preserva o diagnóstico de configuração provincial inválida', () => {
  const result = createGame('0', { provinceSize: { min: 15, max: 5 } })
  expect(result).toMatchObject({
    ok: false, stage: 'provincial', failure: { reason: 'invalid-config', message: expect.any(String) },
  })
  expect(result).not.toHaveProperty('engine')
})

it('preserva os diagnósticos por lote quando a geração esgota as tentativas', () => {
  const terrain = { ...initialTerrainConfig, maxAttempts: 1 }
  const result = createGame('3', { terrain })
  expect(result).toEqual(generateGeographicWorld('3', terrain))
  expect(result).toMatchObject({
    ok: false, stage: 'territorial',
    failure: {
      seed: '3', reason: 'attempts-exhausted',
      batches: expect.arrayContaining([expect.objectContaining({ failure: expect.any(Object) })]),
    },
  })
  expect(result).not.toHaveProperty('engine')
})

it('propaga uma falha da validação geográfica final sem publicar uma instância', () => {
  const failure = {
    ok: false, errors: [{ code: 'DERIVED_STATS', message: 'Falha simulada.' }], warnings: [], diagnostics: null,
  } as const
  const validator = vi.spyOn(validation, 'validateWorld').mockReturnValueOnce(failure)
  try {
    expect(createGame('0')).toEqual({ ok: false, stage: 'validation', seed: '0', failure })
    expect(validator).toHaveBeenCalledTimes(1)
  } finally {
    validator.mockRestore()
  }
})

it('escolhe um país, incrementa uma revisão e preserva a geografia e o snapshot anterior', () => {
  const engine = newGame()
  const original = engine.getSnapshot()
  const originalWorld = engine.exportState().world
  expect(engine.getSnapshot()).toBe(original)
  expect(engine.dispatch(chooseFirst)).toEqual({ ok: true, revision: 1, events: [] })
  const updated = engine.getSnapshot()
  expect(updated).not.toBe(original)
  expect(engine.getSnapshot()).toBe(updated)
  expect(updated.revision).toBe(1)
  expect(updated.selectedPlayerCountryId).toBe(chooseFirst.countryId)
  expect(original.revision).toBe(0)
  expect(original.selectedPlayerCountryId).toBeNull()
  expect(updated.world).toBe(original.world)
  expect(updated.countryTerritorialStats).toBe(original.countryTerritorialStats)
  expect(engine.exportState().world).toEqual(originalWorld)
})

it.each([
  ['país inexistente', { type: 'choose-country', countryId: 'country:999' }, 'country-not-found'],
  ['país sem sufixo', { type: 'choose-country', countryId: 'country:' }, 'invalid-country-id'],
  ['prefixo incorreto', { type: 'choose-country', countryId: 'province:1' }, 'invalid-country-id'],
  ['ID numérico', { type: 'choose-country', countryId: 1 }, 'invalid-country-id'],
  ['comando desconhecido', { type: 'unknown' }, 'unknown-command'],
  ['tipo ausente', {}, 'invalid-command'],
  ['tipo numérico', { type: 1 }, 'invalid-command'],
  ['ID ausente', { type: 'choose-country' }, 'invalid-command'],
  ['comando nulo', null, 'invalid-command'],
  ['array', [chooseFirst], 'invalid-command'],
] as const)('rejeita %s sem alterar estado, RNG ou snapshot', (_label, command, code) => {
  const engine = newGame()
  const snapshot = engine.getSnapshot()
  const state = engine.exportState()
  expect(engine.dispatch(command)).toEqual({ ok: false, code, message: expect.any(String), revision: 0 })
  expect(engine.getSnapshot()).toBe(snapshot)
  expect(engine.exportState()).toEqual(state)
})

it('rejeita campos herdados ou acessores de comando sem executar o getter', () => {
  const engine = newGame()
  const snapshot = engine.getSnapshot()
  const getter = vi.fn(() => chooseFirst.countryId)
  const accessor = Object.defineProperty({ type: 'choose-country' }, 'countryId', { get: getter })
  const inherited: unknown = Object.create(chooseFirst)
  expect(engine.dispatch(accessor)).toMatchObject({ ok: false, code: 'invalid-command' })
  expect(engine.dispatch(inherited)).toMatchObject({ ok: false, code: 'invalid-command' })
  expect(getter).not.toHaveBeenCalled()
  expect(engine.getSnapshot()).toBe(snapshot)
})

it('rejeita nova escolha do mesmo país e de outro país', () => {
  const engine = newGame()
  expect(engine.dispatch(chooseFirst).ok).toBe(true)
  const snapshot = engine.getSnapshot()
  const state = engine.exportState()
  for (const command of [chooseFirst, chooseSecond]) {
    expect(engine.dispatch(command)).toMatchObject({ ok: false, code: 'country-already-chosen', revision: 1 })
    expect(engine.getSnapshot()).toBe(snapshot)
    expect(engine.exportState()).toEqual(state)
  }
})

it('mantém o PRNG na posição inicial após leituras, exportações e escolha', () => {
  const seed = ' 0:"[]\n '
  const engine = newGame(seed)
  const expected = createRandom(JSON.stringify(['simulation', 1, seed])).getState()
  expect(engine.getSnapshot().seed).toBe(seed)
  expect(engine.exportState().rngState).toEqual(expected)
  engine.getSnapshot()
  engine.exportState()
  expect(engine.dispatch(chooseFirst).ok).toBe(true)
  engine.getSnapshot()
  expect(engine.dispatch(chooseSecond).ok).toBe(false)
  expect(engine.exportState().rngState).toEqual(expected)
})

it('bloqueia mutações reais no snapshot, na geografia e nos indicadores aninhados', () => {
  const engine = newGame()
  const snapshot = engine.getSnapshot()
  const state = engine.exportState()
  const { world, countryTerritorialStats } = snapshot
  const country = world.countries['country:1']
  const province = world.provinces['province:1']
  const stats = countryTerritorialStats['country:1']
  assert(country && province && stats)

  const onlyTyped: Readonly<{ revision: number }> = { revision: 0 }
  expect(Reflect.set(onlyTyped, 'revision', 99)).toBe(true)
  expect(Reflect.set(snapshot, 'revision', 99)).toBe(false)
  expect(Reflect.set(world, 'height', 99)).toBe(false)
  expect(Reflect.set(world.tiles, 'length', 0)).toBe(false)
  expect(Reflect.set(world.tiles[0], 'r', 99)).toBe(false)
  expect(Reflect.deleteProperty(world.countries, country.id)).toBe(false)
  expect(Reflect.set(country, 'name', 'Alterado')).toBe(false)
  expect(Reflect.deleteProperty(world.provinces, province.id)).toBe(false)
  expect(Reflect.set(province, 'countryId', null)).toBe(false)
  expect(Reflect.deleteProperty(countryTerritorialStats, country.id)).toBe(false)
  expect(Reflect.set(stats, 'area', 0)).toBe(false)
  expect(Reflect.set(stats.terrainCounts, 'field', 0)).toBe(false)
  expect(engine.getSnapshot()).toBe(snapshot)
  expect(engine.exportState()).toEqual(state)
})

it('exporta dados independentes que preservam o estado em um round-trip JSON', () => {
  const engine = newGame()
  expect(engine.dispatch(chooseFirst).ok).toBe(true)
  const snapshot = engine.getSnapshot()
  const original = engine.exportState()
  const copy = engine.exportState()
  expect(JSON.parse(JSON.stringify(copy))).toEqual(original)
  expect(copy).not.toHaveProperty('countryTerritorialStats')

  const country = copy.world.countries['country:1']
  const province = copy.world.provinces['province:1']
  assert(country && province)
  country.name = 'Alterado'
  province.name = 'Alterada'
  delete copy.world.countries['country:2']
  delete copy.world.provinces['province:2']
  copy.world.tiles[0].r = 99
  copy.world.tiles.pop()
  copy.rngState.state = 1
  copy.selectedPlayerCountryId = null
  expect(Reflect.set(copy.config.terrain.water, 'target', 0.5)).toBe(true)
  expect(Reflect.set(copy.config.terrain.landTargets, 'field', 0.5)).toBe(true)
  expect(Reflect.set(copy.config.provinceSize, 'max', 99)).toBe(true)

  expect(engine.exportState()).toEqual(original)
  expect(engine.getSnapshot()).toBe(snapshot)
  expect(snapshot.world).toEqual(original.world)
})

it('protege os valores padrão, inclusive os parâmetros aninhados', () => {
  expect(Reflect.set(initialWorldConfig, 'width', 99)).toBe(false)
  expect(Reflect.set(initialTerrainConfig, 'width', 99)).toBe(false)
  expect(Reflect.set(initialTerrainConfig.water, 'target', 0.99)).toBe(false)
  expect(Reflect.set(initialTerrainConfig.landTargets, 'field', 0.99)).toBe(false)
  expect(Reflect.set(initialProvinceSize, 'min', 0)).toBe(false)
  expect(initialWorldConfig.width).toBe(32)
  expect(initialTerrainConfig.water.target).toBe(0.45)
  expect(initialTerrainConfig.landTargets.field).toBe(0.45)
  expect(initialProvinceSize).toEqual({ min: 5, max: 15 })
})

it('mantém a configuração efetiva independente da configuração externa', () => {
  const terrain = {
    ...initialTerrainConfig,
    water: { ...initialTerrainConfig.water },
    landTargets: { ...initialTerrainConfig.landTargets },
  }
  const provinceSize = { min: 6, max: 12 }
  const engine = newGame('0', { terrain, provinceSize })
  const original = engine.exportState()
  terrain.width = 99
  terrain.water.target = 0.55
  terrain.landTargets.field = 0.5
  provinceSize.max = 20
  expect(engine.exportState()).toEqual(original)
})

it('publica indicadores coerentes com os seletores territoriais existentes', () => {
  const engine = newGame()
  const { world } = engine.exportState()
  const { countryTerritorialStats } = engine.getSnapshot()
  expect(countryTerritorialStats).toEqual(getAllCountryTerritorialStats(world))
  expect(countryTerritorialStats['country:1']).toEqual(getCountryTerritorialStats(world, 'country:1'))
  const totalArea = Object.values(countryTerritorialStats).reduce((sum, stats) => sum + (stats?.area ?? 0), 0)
  expect(totalArea).toBe(world.tiles.filter((tile) => tile.terrain !== 'sea').length)
})
