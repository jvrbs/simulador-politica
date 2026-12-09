import { assert, expect, it } from 'vitest'
import { initialProvinceSize, initialTerrainConfig, landTerrains, terrainRules } from '../../src/engine/config/terrain.ts'
import type { TerrainConfig } from '../../src/engine/config/terrain.ts'
import { initialTileCount } from '../../src/engine/config/world.ts'
import { generateTerrain, terrainGeneratorVersion } from '../../src/engine/world/generateTerrain.ts'
import { axialToIndex, getNeighbors, indexToAxial } from '../../src/engine/world/hexGeometry.ts'

const config = initialTerrainConfig

function verifyAcceptedMap(seed: string, settings: TerrainConfig) {
  const result = generateTerrain(seed, settings)
  if (!result.ok) throw new Error(JSON.stringify(result))
  const { map, metrics, rejections } = result
  const { counts } = metrics
  const size = settings.width * settings.height
  const land = size - counts.sea
  const waterRatio = counts.sea / size
  expect(map.tiles).toHaveLength(size)
  expect(map.generation.attempt).toBe(rejections.length + 1)
  expect(map.generation.attempt).toBeLessThanOrEqual(settings.maxAttempts)
  expect(waterRatio).toBeGreaterThanOrEqual(settings.water.min)
  expect(waterRatio).toBeLessThanOrEqual(settings.water.max)
  expect(Math.abs(waterRatio - settings.water.target)).toBeLessThanOrEqual(1 / size)
  for (const terrain of landTerrains) {
    expect(counts[terrain]).toBeGreaterThan(0)
    expect(Math.abs(counts[terrain] / land - settings.landTargets[terrain]))
      .toBeLessThanOrEqual(settings.biomeTolerance)
  }
  expect(counts.field).toBeGreaterThanOrEqual(settings.countryCount * settings.fieldTilesPerCountry)
  expect(land).toBeGreaterThanOrEqual(settings.countryCount * settings.landTilesPerCountry)
  expect(metrics.landComponents.reduce((sum, count) => sum + count, 0)).toBe(land)
  expect(metrics.territorialCapacity).toBeGreaterThanOrEqual(settings.countryCount)
  expect(metrics.landComponents[0] / land).toBeGreaterThanOrEqual(terrainRules.minLargestLandShare)
  expect(metrics.smallIslandShare).toBeLessThanOrEqual(terrainRules.maxSmallIslandShare)
  expect(metrics.largestSeaComponent / counts.sea).toBeGreaterThanOrEqual(terrainRules.minLargestSeaShare)
  expect(metrics.sameBiomeEdgeShare).toBeGreaterThanOrEqual(terrainRules.minSameBiomeEdgeShare)
  return result
}

it('preserva os parâmetros experimentais e os limites futuros de província', () => {
  expect(config).toEqual({
    width: 32, height: 24, countryCount: 8,
    water: { min: 0.35, target: 0.45, max: 0.55 },
    landTilesPerCountry: 18, fieldTilesPerCountry: 2,
    landTargets: { field: 0.45, forest: 0.25, mountain: 0.20, desert: 0.10 },
    biomeTolerance: 0.10, maxAttempts: 32,
  })
  expect(initialProvinceSize).toEqual({ min: 5, max: 15 })
})

it('gera os 768 hexágonos sem dono e com IDs únicos, estáveis e ordenados por linha', () => {
  const first = verifyAcceptedMap('0', config)
  const other = verifyAcceptedMap('64', config)
  const { map } = first
  const ids = map.tiles.map((tile) => tile.id)

  expect(map.tiles).toHaveLength(initialTileCount)
  expect(new Set(ids).size).toBe(initialTileCount)
  expect(other.map.tiles.map((tile) => tile.id)).toEqual(ids)
  for (const [index, tile] of map.tiles.entries()) {
    expect(tile.id).toBe(`hex:${index}`)
    expect(axialToIndex(tile, map)).toBe(index)
    expect(indexToAxial(index, map)).toEqual({ q: tile.q, r: tile.r })
    expect(Object.keys(tile).sort()).toEqual(['id', 'q', 'r', 'terrain'])
  }
})

it('repete mapa, rejeições e métricas e produz forma diferente com outra seed', () => {
  const seed = '64'
  const first = verifyAcceptedMap(seed, config)
  expect(first.map.generation.attempt).toBeGreaterThan(1)
  expect(generateTerrain(seed)).toEqual(first)
  expect(first.map.generation).toMatchObject({ seed, version: terrainGeneratorVersion })
  expect(JSON.parse(JSON.stringify(first))).toEqual(first)

  const other = verifyAcceptedMap('0', config)
  expect(first.map.tiles.map((tile) => tile.terrain)).not.toEqual(other.map.tiles.map((tile) => tile.terrain))
})

it('permite reproduzir pelo metadado do mapa sem reter referências da configuração', () => {
  const settings = Object.freeze({
    ...config,
    water: Object.freeze({ ...config.water }),
    landTargets: Object.freeze({ ...config.landTargets }),
    width: 24,
    height: 20,
  })
  const before = JSON.stringify(settings)
  const result = verifyAcceptedMap('0', settings)
  const { width, height, generation } = result.map
  expect(JSON.stringify(settings)).toBe(before)
  expect(generation.settings.water).not.toBe(settings.water)
  expect(generation.settings.landTargets).not.toBe(settings.landTargets)
  expect(generateTerrain(generation.seed, { width, height, ...generation.settings })).toEqual(result)
})

it('confere componentes, proporções e agrupamento por uma travessia independente em mapas reais', () => {
  for (const seed of ['0', '64', '99']) {
    const { map, metrics } = verifyAcceptedMap(seed, config)
    const counts = { field: 0, forest: 0, mountain: 0, desert: 0, sea: 0 }
    const landComponents: number[] = []
    const seaComponents: number[] = []
    const unvisited = new Set(map.tiles.map((tile) => tile.id))
    let landEdges = 0
    let sameBiomeEdges = 0

    function neighbors(index: number) {
      const positions = getNeighbors(map.tiles[index], map)
      assert(positions !== null)
      return positions.map((position) => {
        const neighborIndex = axialToIndex(position, map)
        assert(neighborIndex !== null)
        return neighborIndex
      })
    }

    for (const [index, tile] of map.tiles.entries()) {
      counts[tile.terrain] += 1
      const sea = tile.terrain === 'sea'
      if (!sea) {
        for (const neighbor of neighbors(index)) {
          if (map.tiles[neighbor].terrain === 'sea') continue
          landEdges += 1
          if (map.tiles[neighbor].terrain === tile.terrain) sameBiomeEdges += 1
        }
      }
      if (!unvisited.delete(tile.id)) continue
      const stack = [index]
      let size = 0
      while (stack.length > 0) {
        const current = stack.pop()
        assert(current !== undefined)
        size += 1
        for (const neighbor of neighbors(current)) {
          const next = map.tiles[neighbor]
          if ((next.terrain === 'sea') === sea && unvisited.delete(next.id)) stack.push(neighbor)
        }
      }
      if (sea) seaComponents.push(size)
      else landComponents.push(size)
    }
    expect(counts).toEqual(metrics.counts)
    expect(landComponents.sort((a, b) => b - a)).toEqual(metrics.landComponents)
    expect(Math.max(...seaComponents)).toBe(metrics.largestSeaComponent)
    expect(sameBiomeEdges / landEdges).toBe(metrics.sameBiomeEdgeShare)
    expect(landComponents.reduce((sum, size) => sum + Math.floor(size / config.landTilesPerCountry), 0))
      .toBe(metrics.territorialCapacity)
  }
})

it.each([
  { width: 0 }, { width: 256, height: 257 }, { height: Infinity }, { width: 12.5 },
  { countryCount: 100 }, { countryCount: -1 }, { landTilesPerCountry: 0 }, { fieldTilesPerCountry: 0 },
  { landTilesPerCountry: 40, fieldTilesPerCountry: 40 },
  { water: { min: 0.65, target: 0.65, max: 0.55 } },
  { water: { min: 0.90, target: 0.91, max: 0.92 } },
  { water: { min: 0.35, target: 0.35, max: 0.35 } },
  { landTargets: { ...config.landTargets, field: NaN } },
  { landTargets: { ...config.landTargets, field: 0.80 } },
  { biomeTolerance: 0.11 }, { maxAttempts: 0 }, { maxAttempts: 33 },
])('rejeita configuração inválida antes das tentativas (%j)', (override) => {
  const result = generateTerrain('inválida', { ...config, ...override })
  assert(!result.ok)
  expect(result).toEqual({ ok: false, reason: 'invalid-config', seed: 'inválida', message: expect.any(String) })
})

it('retorna diagnósticos estáveis quando uma tentativa é insuficiente', () => {
  const settings = { ...config, maxAttempts: 1 }
  const result = generateTerrain('64', settings)
  assert(!result.ok && result.reason === 'attempts-exhausted')
  expect(result.seed).toBe('64')
  expect(result.attempts).toBe(1)
  expect(result.rejections[0].attempt).toBe(1)
  expect(result.rejections[0].reasons.length).toBeGreaterThan(0)
  expect(generateTerrain('64', settings)).toEqual(result)
  expect(verifyAcceptedMap('64', config).rejections[0]).toEqual(result.rejections[0])
})

it('encerra após exatamente 32 tentativas em uma grade pequena que reprova o agrupamento', () => {
  const settings = { ...config, width: 5, height: 4, countryCount: 1, landTilesPerCountry: 5 }
  const result = generateTerrain('0', settings)
  assert(!result.ok && result.reason === 'attempts-exhausted')
  expect(result.attempts).toBe(32)
  expect(result.rejections.map(({ attempt }) => attempt)).toEqual(Array.from({ length: 32 }, (_, index) => index + 1))
  expect(result.rejections.every(({ reasons }) => reasons.includes('biome-clustering'))).toBe(true)
})

it('gera terrenos no ambiente headless dos testes', () => {
  expect('document' in globalThis).toBe(false)
  expect(generateTerrain('headless').ok).toBe(true)
})

it.each([config.water.target, config.water.min, config.water.max])(
  'gera as 100 seeds fixas para o alvo de água %s',
  (target) => {
    const settings = { ...config, water: { ...config.water, target } }
    let singleLandmass = 0
    let multipleLandmasses = 0
    for (let seed = 0; seed < 100; seed += 1) {
      const { metrics } = verifyAcceptedMap(String(seed), settings)
      if (metrics.landComponents.length === 1) singleLandmass += 1
      else multipleLandmasses += 1
    }
    expect(singleLandmass).toBeGreaterThan(0)
    expect(multipleLandmasses).toBeGreaterThan(0)
  },
)
