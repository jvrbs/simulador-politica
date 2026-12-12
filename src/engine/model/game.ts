import type { TerrainConfig } from '../config/terrain.ts'
import type { RandomState } from '../random/random.ts'
import type { AllCountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'
import type { ProvinceSize } from '../world/generateProvinces.ts'
import type { GameDate } from './calendar.ts'
import type { CountryId, WorldState } from './world.ts'

export const gameSchemaVersion = 2

export interface GameConfig {
  terrain: TerrainConfig
  provinceSize: ProvinceSize
}

export interface GameState {
  schemaVersion: typeof gameSchemaVersion
  seed: string
  config: GameConfig
  rngState: RandomState
  day: number
  revision: number
  selectedPlayerCountryId: CountryId | null
  world: WorldState
}

export function copyGameConfig({ terrain, provinceSize }: GameConfig): GameConfig {
  return {
    terrain: { ...terrain, water: { ...terrain.water }, landTargets: { ...terrain.landTargets } },
    provinceSize: { ...provinceSize },
  }
}

export type DeepReadonly<T> = {
  readonly [Key in keyof T]: DeepReadonly<T[Key]>
}

export type GameSnapshot = DeepReadonly<
  Pick<GameState, 'seed' | 'day' | 'revision' | 'selectedPlayerCountryId' | 'world'> & {
    date: GameDate
    countryTerritorialStats: AllCountryTerritorialStats
  }
>
