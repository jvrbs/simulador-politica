import type { TerrainConfig } from '../config/terrain.ts'
import type { RandomState } from '../random/random.ts'
import type { AllCountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'
import type { ProvinceSize } from '../world/generateProvinces.ts'
import type { CountryId, WorldState } from './world.ts'

export const gameSchemaVersion = 1

export interface GameConfig {
  terrain: TerrainConfig
  provinceSize: ProvinceSize
}

export interface GameState {
  schemaVersion: typeof gameSchemaVersion
  seed: string
  config: GameConfig
  rngState: RandomState
  revision: number
  selectedPlayerCountryId: CountryId | null
  world: WorldState
}

export type DeepReadonly<T> = {
  readonly [Key in keyof T]: DeepReadonly<T[Key]>
}

export type GameSnapshot = DeepReadonly<
  Pick<GameState, 'seed' | 'revision' | 'selectedPlayerCountryId' | 'world'> & {
    countryTerritorialStats: AllCountryTerritorialStats
  }
>
