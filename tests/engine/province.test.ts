import { assert, expect, it } from 'vitest'
import { initialProvinceSize, initialTerrainConfig } from '../../src/engine/config/terrain.ts'
import type { CountryId, HexTile, WorldState } from '../../src/engine/model/world.ts'
import { generateProvinces } from '../../src/engine/world/generateProvinces.ts'
import { generateProvincialWorld } from '../../src/engine/world/generateProvincialWorld.ts'
import { generateTerritorialWorld } from '../../src/engine/world/generateTerritorialWorld.ts'
import { offsetToAxial } from '../../src/engine/world/hexGeometry.ts'
import { inspectProvinces } from './provinceInspection.ts'

function fixture(rows: readonly string[]): WorldState {
  const width = rows[0].length
  const countries: WorldState['countries'] = {}
  const tiles = rows.flatMap((row, r) => Array.from(row, (symbol, col): HexTile => {
    const id = `hex:${r * width + col}` as const
    const position = offsetToAxial({ col, row: r })
    if (symbol === '~') return { id, ...position, terrain: 'sea', countryId: null, provinceId: null }
    const countryId: CountryId = `country:${symbol}`
    countries[countryId] ??= { id: countryId, name: symbol, color: '#808080', capitalHexId: id }
    return { id, ...position, terrain: 'field', countryId, provinceId: null }
  }))
  return { width, height: rows.length, tiles, countries, provinces: {} }
}

function removeProvincialDivision(world: WorldState): WorldState {
  return { ...world, provinces: {}, tiles: world.tiles.map((tile) => ({ ...tile, provinceId: null })) }
}

it.each([5, 15, 16, 31])('subdivide um componente linear de %i células respeitando os limites', (length) => {
  const world = fixture(['A'.repeat(length)])
  const result = generateProvinces(world, 'limites')
  assert(result.ok)
  const report = inspectProvinces(result.world, initialProvinceSize)
  expect(report.violations).toEqual([])
  expect(report.assignedTiles).toBe(length)
  expect(report.provinceCount).toBe(Math.ceil(length / initialProvinceSize.max))
  expect(removeProvincialDivision(result.world)).toEqual(world)
})

it('subdivide uma ilha elegível separadamente e deixa uma ilhota sem província', () => {
  const world = fixture(['AAAAAAAA~AAAAA~AAA~BBBBBBBB'])
  const result = generateProvinces(world, 'ilhas')
  assert(result.ok)
  const report = inspectProvinces(result.world, initialProvinceSize)
  expect(report.violations).toEqual([])
  expect(report.countries).toEqual([
    { id: 'country:A', area: 16, sizes: [8, 5], unassigned: 3 },
    { id: 'country:B', area: 8, sizes: [8], unassigned: 0 },
  ])
  expect(result.diagnostics.smallComponents).toBe(1)
  for (const index of [15, 16, 17]) {
    expect(result.world.tiles[index]).toMatchObject({ countryId: 'country:A', provinceId: null })
  }
})

it('mantém sobras válidas quando os limites não comportam uma divisão completa', () => {
  const world = fixture(['AAAAAABBBBB'])
  const size = { min: 5, max: 5 }
  const result = generateProvinces(world, 'sobras', size)
  assert(result.ok)
  const report = inspectProvinces(result.world, size)
  expect(report.violations).toEqual([])
  expect(report.countries.map(({ sizes, unassigned }) => [sizes, unassigned])).toEqual([[[5], 1], [[5], 0]])
  expect(result.diagnostics).toMatchObject({ eligibleTiles: 11, assignedTiles: 10, eligibleComponentsWithLeftovers: 1 })
})

it('mantém um país pequeno sem províncias e cobre os componentes elegíveis irregulares', () => {
  const world = fixture([
    'AAA~~~~BBB',
    'A~~~~~~~BB',
    'AAAAAA~~~~',
    '~~~~~AA~~~',
    '~CC~~AAAA~',
    '~~~~~AA~~~',
  ])
  const result = generateProvinces(world, 'irregular', { min: 3, max: 6 })
  assert(result.ok)
  const report = inspectProvinces(result.world, { min: 3, max: 6 })
  expect(report.violations).toEqual([])
  expect(report.countries.find(({ id }) => id === 'country:C')).toEqual({ id: 'country:C', area: 2, sizes: [], unassigned: 2 })
  expect(result.diagnostics.assignedTiles).toBeGreaterThan(10)
})

it('mantém a entrada congelada e produz resultado repetível e serializável', () => {
  const territorial = generateTerritorialWorld('32')
  assert(territorial.ok)
  const { world } = territorial
  for (const tile of world.tiles) Object.freeze(tile)
  for (const country of Object.values(world.countries)) Object.freeze(country)
  Object.freeze(world.tiles)
  Object.freeze(world.countries)
  Object.freeze(world.provinces)
  Object.freeze(world)
  const before = JSON.stringify(world)

  const result = generateProvinces(world, '32')
  assert(result.ok)
  expect(result.world.countries).not.toBe(world.countries)
  expect(result.world.countries['country:1']).not.toBe(world.countries['country:1'])
  expect(JSON.stringify(world)).toBe(before)
  expect(removeProvincialDivision(result.world)).toEqual(world)
  expect(JSON.parse(JSON.stringify(result))).toEqual(result)
  expect(generateProvinces(world, '32')).toEqual(result)
  const other = generateProvinces(world, 'seed alternativa')
  assert(other.ok)
  expect(other.world.tiles.map((t) => t.provinceId)).not.toEqual(result.world.tiles.map((t) => t.provinceId))
})

it.each([{ min: 0, max: 5 }, { min: 6, max: 5 }, { min: 1, max: 5.5 }, { min: NaN, max: Infinity }, { min: 1, max: 65537 }])(
  'rejeita limites inválidos %j',
  (size) => expect(generateProvinces(fixture(['AAAAAA']), 'seed', size)).toMatchObject({ ok: false, reason: 'invalid-config' }),
)

it('rejeita mundos malformados ou incompatíveis', () => {
  const world = fixture(['AAAAA~AAA~BBBBB'])
  const badCapital = { ...world.countries['country:A'], id: 'country:A', name: 'A', color: '#808080', capitalHexId: 'hex:6' } as const
  for (const invalid of [
    { ...world, width: 0 },
    { ...world, tiles: world.tiles.slice(1) },
    { ...world, tiles: [...world.tiles].reverse() },
    { ...world, tiles: world.tiles.map((tile, i) => i === 1 ? { ...tile, id: 'hex:0' as const } : tile) },
    { ...world, tiles: world.tiles.map((tile, i) => i === 0 ? { ...tile, countryId: 'country:missing' as const, terrain: 'field' as const } : tile) },
    { ...world, countries: { ...world.countries, 'country:A': badCapital } },
    { ...world, countries: { ...world.countries, 'country:A': { ...badCapital, capitalHexId: 'hex:5' as const } } },
  ]) {
    expect(generateProvinces(invalid, 'seed')).toMatchObject({ ok: false, reason: 'invalid-world' })
  }
})

it('protege divisões já existentes, inclusive quando apenas parte foi preenchida', () => {
  const world = fixture(['AAAAAA'])
  const result = generateProvinces(world, 'seed')
  assert(result.ok)
  const before = JSON.stringify(result.world)
  for (const existing of [result.world, { ...world, provinces: result.world.provinces }, { ...result.world, provinces: {} }]) {
    expect(generateProvinces(existing, 'outra seed')).toMatchObject({ ok: false, reason: 'already-subdivided' })
  }
  expect(JSON.stringify(result.world)).toBe(before)
})

it('preserva a regeneração da seed 33 e os diagnósticos das etapas anteriores', () => {
  const prior = generateTerritorialWorld('33')
  assert(prior.ok)
  const result = generateProvincialWorld('33')
  assert(result.ok)
  expect(result.batches).toHaveLength(2)
  expect(result.terrain.generation.seed).toBe(JSON.stringify(['territory-terrain', 1, '33', 2]))
  expect(result.batches.map((batch) => [batch.terrainAttempts, batch.territoryAttempts])).toEqual([[1, 32], [3, 4]])
  expect(result.batches).toEqual(prior.batches)
  expect(result.terrain).toEqual(prior.terrain)
  expect(removeProvincialDivision(result.world)).toEqual(prior.world)
})

it('identifica a etapa de falha sem regenerar território por dificuldades provinciais', () => {
  expect(generateProvincialWorld('0', { ...initialTerrainConfig, width: 0 }))
    .toMatchObject({ ok: false, stage: 'territorial', failure: { reason: 'invalid-config' } })
  expect(generateProvincialWorld('0', undefined, { min: 5, max: 1 }))
    .toMatchObject({ ok: false, stage: 'provincial', failure: { reason: 'invalid-config' } })
  const result = generateProvincialWorld('0', undefined, { min: 768, max: 768 })
  assert(result.ok)
  expect(result.batches).toHaveLength(1)
  expect(result.provinceGeneration.eligibleTiles).toBe(0)
  expect(result.provinceGeneration.provinceCount).toBe(0)
})

it.each([0.35, 0.45, 0.55])('valida os 100 mundos com alvo de água %s', (target) => {
  const settings = { ...initialTerrainConfig, water: { ...initialTerrainConfig.water, target } }
  for (let index = 0; index < 100; index += 1) {
    const seed = String(index)
    const result = generateProvincialWorld(seed, settings)
    const baseline = generateTerritorialWorld(seed, settings)
    if (!result.ok || !baseline.ok) throw new Error(JSON.stringify({ seed, result, baseline }))
    const { violations, countries, ...totals } = inspectProvinces(result.world, initialProvinceSize)
    expect(violations, seed).toEqual([])
    expect(result.provinceGeneration).toMatchObject(totals)
    expect(countries).toHaveLength(settings.countryCount)
    expect(removeProvincialDivision(result.world)).toEqual(baseline.world)
    expect(result.batches).toEqual(baseline.batches)
    expect(result.terrain).toEqual(baseline.terrain)
  }
}, 20000)
