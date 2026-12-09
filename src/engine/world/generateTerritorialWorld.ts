import { initialTerrainConfig } from '../config/terrain.ts'
import type { TerrainConfig } from '../config/terrain.ts'
import { territoryRules } from '../config/territory.ts'
import type { TerrainMap } from '../model/terrain.ts'
import type { WorldState } from '../model/world.ts'
import { distributeCountries, territoryGeneratorVersion } from './distributeCountries.ts'
import type { TerritoryResult } from './distributeCountries.ts'
import { generateTerrain } from './generateTerrain.ts'
import type { TerrainGenerationResult } from './generateTerrain.ts'

interface WorldGenerationBatch {
  readonly terrainSeed: string
  readonly terrainAttempts: number
  readonly territoryAttempts: number
  readonly failure?: Extract<TerrainGenerationResult | TerritoryResult, { ok: false }>
}

export type TerritorialWorldResult =
  | { readonly ok: true; readonly seed: string; readonly terrain: TerrainMap; readonly world: WorldState; readonly batches: readonly WorldGenerationBatch[] }
  | { readonly ok: false; readonly seed: string; readonly reason: 'invalid-config' | 'invalid-terrain' | 'attempts-exhausted'; readonly batches: readonly WorldGenerationBatch[] }

export function generateTerritorialWorld(seed: string, config: TerrainConfig = initialTerrainConfig): TerritorialWorldResult {
  const batches: WorldGenerationBatch[] = []
  for (let batch = 1; batch <= territoryRules.maxTerrainBatches; batch += 1) {
    const terrainSeed = batch === 1 ? seed : JSON.stringify(['territory-terrain', territoryGeneratorVersion, seed, batch])
    const terrain = generateTerrain(terrainSeed, config)
    if (!terrain.ok) {
      const terrainAttempts = terrain.reason === 'attempts-exhausted' ? terrain.attempts : 0
      batches.push({ terrainSeed, terrainAttempts, territoryAttempts: 0, failure: terrain })
      if (terrain.reason === 'invalid-config') return { ok: false, seed, reason: terrain.reason, batches }
      continue
    }

    const territory = distributeCountries(terrain.map)
    const terrainAttempts = terrain.map.generation.attempt
    if (territory.ok) {
      batches.push({ terrainSeed, terrainAttempts, territoryAttempts: territory.attempt })
      return { ok: true, seed, terrain: terrain.map, world: territory.world, batches }
    }

    const territoryAttempts = territory.reason === 'attempts-exhausted' ? territory.attempts : 0
    batches.push({ terrainSeed, terrainAttempts, territoryAttempts, failure: territory })
    if (territory.reason === 'invalid-config' || territory.reason === 'invalid-terrain') {
      return { ok: false, seed, reason: territory.reason, batches }
    }
  }
  return { ok: false, seed, reason: 'attempts-exhausted', batches }
}
