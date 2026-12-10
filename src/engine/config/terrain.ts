import type { Terrain } from '../model/world.ts'
import { initialWorldConfig } from './world.ts'
import type { WorldConfig } from './world.ts'

export type LandTerrain = Exclude<Terrain, 'sea'>
export const landTerrains = Object.freeze(['field', 'forest', 'mountain', 'desert'] as const)

export interface TerrainConfig extends WorldConfig {
  readonly water: { readonly target: number; readonly min: number; readonly max: number }
  readonly landTilesPerCountry: number
  readonly fieldTilesPerCountry: number
  readonly landTargets: Readonly<Record<LandTerrain, number>>
  readonly biomeTolerance: number
  readonly maxAttempts: number
}

export const terrainRules = Object.freeze({
  maxTiles: 65536,
  maxAttempts: 32,
  maxBiomeTolerance: 0.10,
  elevationPasses: 12,
  moisturePasses: 7,
  coastWeight: 0.075,
  coastExponent: 4,
  smallIslandMaxTiles: 4,
  maxSmallIslandShare: 0.05,
  minLargestLandShare: 0.50,
  minLargestSeaShare: 0.65,
  minSameBiomeEdgeShare: 0.65,
})

export const initialTerrainConfig: TerrainConfig = Object.freeze({
  ...initialWorldConfig,
  water: Object.freeze({ target: 0.45, min: 0.35, max: 0.55 }),
  landTilesPerCountry: 18,
  fieldTilesPerCountry: 2,
  landTargets: Object.freeze({ field: 0.45, forest: 0.25, mountain: 0.20, desert: 0.10 }),
  biomeTolerance: terrainRules.maxBiomeTolerance,
  maxAttempts: terrainRules.maxAttempts,
})

export const initialProvinceSize = Object.freeze({ min: 5, max: 15 } as const)
