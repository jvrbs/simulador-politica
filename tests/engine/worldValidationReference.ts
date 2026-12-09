import { initialTerrainConfig, landTerrains, terrainRules } from '../../src/engine/config/terrain.ts'
import type { TerrainConfig } from '../../src/engine/config/terrain.ts'
import type { WorldState } from '../../src/engine/model/world.ts'
import type { ProvinceSize } from '../../src/engine/world/generateProvinces.ts'
import { inspectGeography } from './geographicInspection.ts'
import { inspectProvinces } from './provinceInspection.ts'
import { inspectTerritories } from './territoryInspection.ts'

export const validationBatches = [
  { label: '35% / 0–99', target: 0.35, first: 0 },
  { label: '45% / 0–99', target: 0.45, first: 0 },
  { label: '55% / 0–99', target: 0.55, first: 0 },
  { label: '45% / 100–199', target: 0.45, first: 100 },
] as const

export function validationProfile(target: number): TerrainConfig {
  return { ...initialTerrainConfig, water: { ...initialTerrainConfig.water, target } }
}

// Vizinhança independente do motor, em coordenadas offset.
function referenceTerrain(world: WorldState, config: TerrainConfig) {
  const adjacent = world.tiles.map((_, index) => {
    const col = index % world.width
    const row = Math.floor(index / world.width)
    const diagonal = col + (row % 2 ? 1 : -1)
    return [[col - 1, row], [col + 1, row], [col, row - 1], [diagonal, row - 1], [col, row + 1], [diagonal, row + 1]]
      .filter(([c, r]) => c >= 0 && c < world.width && r >= 0 && r < world.height)
      .map(([c, r]) => r * world.width + c)
  })
  const counts = { sea: 0, field: 0, forest: 0, mountain: 0, desert: 0 }
  const landSizes: number[] = []
  const seaSizes: number[] = []
  const visited = new Set<number>()
  let sameBiome = 0
  let landEdges = 0
  for (const [index, tile] of world.tiles.entries()) {
    counts[tile.terrain] += 1
    const sea = tile.terrain === 'sea'
    if (!sea) {
      for (const next of adjacent[index]) {
        if (next <= index || world.tiles[next].terrain === 'sea') continue
        landEdges += 1
        if (world.tiles[next].terrain === tile.terrain) sameBiome += 1
      }
    }
    if (visited.has(index)) continue
    const stack = [index]
    visited.add(index)
    let size = 0
    while (stack.length > 0) {
      const current = stack.pop()
      if (current === undefined) throw new Error('Pilha de referência inconsistente.')
      size += 1
      for (const next of adjacent[current]) {
        if (visited.has(next) || (world.tiles[next].terrain === 'sea') !== sea) continue
        visited.add(next)
        stack.push(next)
      }
    }
    if (sea) seaSizes.push(size)
    else landSizes.push(size)
  }
  const land = world.tiles.length - counts.sea
  const capacity = landSizes.reduce((sum, size) => sum + Math.floor(size / config.landTilesPerCountry), 0)
  const tiny = landSizes.filter((size) => size <= terrainRules.smallIslandMaxTiles).reduce((a, b) => a + b, 0)
  const waterShare = counts.sea / world.tiles.length
  const valid = Object.values(counts).every((count) => count > 0)
    && waterShare >= config.water.min && waterShare <= config.water.max
    && landTerrains.every((kind) => Math.abs(counts[kind] / land - config.landTargets[kind]) <= config.biomeTolerance + 1e-12)
    && land >= config.countryCount * config.landTilesPerCountry
    && counts.field >= config.countryCount * config.fieldTilesPerCountry
    && capacity >= config.countryCount
    && Math.max(...landSizes) / land >= terrainRules.minLargestLandShare
    && tiny / land <= terrainRules.maxSmallIslandShare
    && Math.max(...seaSizes) / counts.sea >= terrainRules.minLargestSeaShare
    && sameBiome / landEdges >= terrainRules.minSameBiomeEdgeShare
  return { valid, counts, landSizes, waterShare }
}

export function inspectCompleteWorld(world: WorldState, terrain: Parameters<typeof inspectTerritories>[1], config: TerrainConfig, size: ProvinceSize) {
  const nationalOnly: WorldState = {
    ...world, provinces: {}, tiles: world.tiles.map((tile) => ({ ...tile, provinceId: null })),
  }
  const terrainReport = referenceTerrain(world, config)
  const territorial = inspectTerritories(nationalOnly, terrain)
  const provincial = inspectProvinces(world, size)
  const geography = inspectGeography(world)
  const violations = [...territorial.violations, ...provincial.violations, ...geography.violations]
  if (!terrainReport.valid || world.width !== config.width || world.height !== config.height
    || world.tiles.length !== config.width * config.height) violations.push('terreno ou dimensões')
  return { violations, terrainReport, territorial, provincial, geography }
}
