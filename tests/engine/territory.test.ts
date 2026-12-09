import { assert, expect, it } from 'vitest'
import { initialTerrainConfig } from '../../src/engine/config/terrain.ts'
import type { TerrainMap, TerrainTile } from '../../src/engine/model/terrain.ts'
import type { Terrain } from '../../src/engine/model/world.ts'
import { distributeCountries } from '../../src/engine/world/distributeCountries.ts'
import { generateTerrain, terrainGeneratorVersion } from '../../src/engine/world/generateTerrain.ts'
import { generateTerritorialWorld } from '../../src/engine/world/generateTerritorialWorld.ts'
import { offsetToAxial } from '../../src/engine/world/hexGeometry.ts'
import { inspectTerritories } from './territoryInspection.ts'

function fixture(rows: readonly string[], countryCount = 2, landTilesPerCountry = 4): TerrainMap {
  const types: Readonly<Record<string, Terrain>> = { F: 'field', M: 'mountain', D: 'desert', '~': 'sea' }
  const width = rows[0].length
  const tiles = rows.flatMap((row, r) => Array.from(row, (symbol, col): TerrainTile => ({
    id: `hex:${r * width + col}`,
    ...offsetToAxial({ col, row: r }),
    terrain: types[symbol],
  })))
  const { water, landTargets, biomeTolerance, maxAttempts } = initialTerrainConfig
  return {
    width, height: rows.length, tiles,
    generation: {
      seed: 'fixture', version: terrainGeneratorVersion, attempt: 1,
      settings: { water, landTargets, biomeTolerance, maxAttempts, countryCount, landTilesPerCountry, fieldTilesPerCountry: 2 },
    },
  }
}

it('distribui ilhas ao país principal mais próximo, com desempate estável', () => {
  const map = fixture(['FFFF~~F~~FFFF'])
  const first = distributeCountries(map)
  assert(first.ok)
  expect(first.world.tiles[6].countryId).toBe('country:1')
  expect(first.world.tiles[3].countryId).toBe('country:1')
  expect(first.world.tiles[9].countryId).toBe('country:2')
  expect(first.world.countries['country:1']?.capitalHexId).toBe('hex:1')
  expect(first.world.countries['country:2']?.capitalHexId).toBe('hex:10')
  expect(inspectTerritories(first.world, map).countries.map((country) => country.components)).toEqual([[4, 1], [4]])
  expect(distributeCountries(map)).toEqual(first)

  const closer = distributeCountries(fixture(['FFFF~~~F~FFFF']))
  assert(closer.ok)
  expect(closer.world.tiles[7].countryId).toBe('country:2')
})

it('detecta escassez de campos mesmo quando a área total comporta os países', () => {
  const map = fixture(['FFMMMMMM'])
  expect(distributeCountries(map)).toEqual({
    ok: false, reason: 'terrain-infeasible', seed: 'fixture', capacity: 1, required: 2,
  })
})

it('rejeita uma ilha secundária grande demais para manter a capital no maior componente', () => {
  const map = fixture(['FFFF~~MMMMM'], 1)
  const result = distributeCountries(map, { ...map.generation.settings, maxAttempts: 1 })
  expect(result).toMatchObject({
    ok: false, reason: 'attempts-exhausted', attempts: 1,
    rejections: [{ attempt: 1, detail: { reason: 'secondary-too-large', size: 5 } }],
  })
})

it('encerra buscas quando a capacidade agregada encobre uma divisão impossível', () => {
  // O corredor só admite duas metades de quatro células. Uma delas não tem campo.
  const map = fixture(['FFFFMMMM'])
  const result = distributeCountries(map)
  assert(!result.ok && result.reason === 'attempts-exhausted')
  expect(result.attempts).toBe(32)
  expect(result.rejections.map(({ attempt }) => attempt)).toEqual(Array.from({ length: 32 }, (_, i) => i + 1))
  expect(result.rejections.some(({ detail }) => detail.reason === 'minimum-fields')).toBe(true)
  const single = distributeCountries(map, { ...map.generation.settings, maxAttempts: 1 })
  expect(single).toEqual({ ...result, attempts: 1, rejections: result.rejections.slice(0, 1) })
})

it('distingue configuração inválida de terreno malformado ou incompatível', () => {
  const map = fixture(['FFFF~~FFFF'])
  for (const override of [{ maxAttempts: 0 }, { maxAttempts: 33 }, { countryCount: NaN }, { landTilesPerCountry: 1.5 }, { fieldTilesPerCountry: 0 }]) {
    expect(distributeCountries(map, { ...map.generation.settings, ...override })).toMatchObject({ ok: false, reason: 'invalid-config' })
  }
  expect(distributeCountries(map, { ...map.generation.settings, countryCount: 3 })).toMatchObject({ ok: false, reason: 'invalid-terrain' })
  for (const invalid of [
    { ...map, width: 3 },
    { ...map, tiles: [...map.tiles].reverse() },
    { ...map, tiles: [map.tiles[0], { ...map.tiles[1], id: map.tiles[0].id }, ...map.tiles.slice(2)] },
    { ...map, tiles: [{ ...map.tiles[0], q: NaN }, ...map.tiles.slice(1)] },
    { ...map, generation: { ...map.generation, version: 99 } },
    { ...map, generation: { ...map.generation, attempt: 0 } },
  ]) {
    expect(distributeCountries(invalid)).toMatchObject({ ok: false, reason: 'invalid-terrain' })
  }
})

it('preserva o TerrainMap congelado, mantém ordem e admite round-trip JSON', () => {
  const terrain = generateTerrain('32')
  assert(terrain.ok)
  const { map } = terrain
  const before = JSON.stringify(map)
  Object.freeze(map.tiles)
  for (const tile of map.tiles) Object.freeze(tile)
  Object.freeze(map.generation)
  Object.freeze(map)

  const result = distributeCountries(map)
  assert(result.ok)
  const inspection = inspectTerritories(result.world, map)
  expect(inspection.violations).toEqual([])
  expect(inspection.countries).toHaveLength(8)
  expect(JSON.stringify(map)).toBe(before)
  expect(JSON.parse(JSON.stringify(result))).toEqual(result)
  expect(distributeCountries(map)).toEqual(result)
})

it('muda fronteiras com a seed mesmo quando o terreno é idêntico', () => {
  const source = generateTerrain('0')
  assert(source.ok)
  const first = distributeCountries(source.map)
  const second = distributeCountries({ ...source.map, generation: { ...source.map.generation, seed: 'territorial' } })
  assert(first.ok && second.ok)
  const unlabelled = (world: typeof first.world) => {
    const starts = new Map<string, string>()
    return world.tiles.map(({ id, countryId }) => {
      if (countryId === null) return null
      if (!starts.has(countryId)) starts.set(countryId, id)
      return starts.get(countryId)
    })
  }
  expect(unlabelled(first.world)).not.toEqual(unlabelled(second.world))
})

it('aceita dimensões e quantidade de países alternativas', () => {
  const result = generateTerritorialWorld('0', { ...initialTerrainConfig, width: 24, height: 20, countryCount: 5 })
  assert(result.ok)
  expect(result.world.tiles).toHaveLength(480)
  expect(Object.keys(result.world.countries)).toHaveLength(5)
  expect(inspectTerritories(result.world, result.terrain).violations).toEqual([])
})

it('regenera terreno de forma explícita quando a distribuição direta se esgota', () => {
  const original = generateTerrain('33')
  assert(original.ok)
  const failed = distributeCountries(original.map)
  expect(failed).toMatchObject({ ok: false, reason: 'attempts-exhausted', attempts: 32 })
  const result = generateTerritorialWorld('33')
  assert(result.ok)
  expect(result.batches).toHaveLength(2)
  expect(result.batches[0].failure).toEqual(failed)
  expect(result.terrain.generation.seed).toBe(JSON.stringify(['territory-terrain', 1, '33', 2]))
  expect(result.terrain.tiles.map(({ terrain }) => terrain)).not.toEqual(original.map.tiles.map(({ terrain }) => terrain))
  expect(generateTerritorialWorld('33')).toEqual(result)
})

it('limita a regeneração total e encerra imediatamente em configuração inválida', () => {
  const invalid = generateTerritorialWorld('0', { ...initialTerrainConfig, width: 0 })
  expect(invalid).toMatchObject({ ok: false, reason: 'invalid-config', batches: [{ terrainAttempts: 0, territoryAttempts: 0 }] })
  const unresolved = generateTerritorialWorld('0', { ...initialTerrainConfig, width: 5, height: 4, countryCount: 1, landTilesPerCountry: 5 })
  assert(!unresolved.ok && unresolved.reason === 'attempts-exhausted')
  expect(unresolved.batches).toHaveLength(3)
  expect(unresolved.batches.every((batch) => batch.terrainAttempts <= 32 && batch.territoryAttempts <= 32)).toBe(true)
})

it.each([0.35, 0.45, 0.55])('valida independentemente os 100 mundos com alvo de água %s', (target) => {
  const config = { ...initialTerrainConfig, water: { ...initialTerrainConfig.water, target } }
  for (let index = 0; index < 100; index += 1) {
    const result = generateTerritorialWorld(String(index), config)
    if (!result.ok) throw new Error(JSON.stringify(result))
    expect(inspectTerritories(result.world, result.terrain).violations, `seed ${index}`).toEqual([])
  }
})
