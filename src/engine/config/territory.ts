import type { TerrainConfig } from './terrain.ts'

export interface TerritoryConfig extends Pick<TerrainConfig, 'countryCount' | 'landTilesPerCountry' | 'fieldTilesPerCountry'> {
  readonly maxAttempts: number
}

export const territoryRules = Object.freeze({
  maxAttempts: 32,
  maxTerrainBatches: 3,
  provisionalColor: '#808080',
})
