import { copyBalanceConfig } from '../config/balance.ts'
import type { BalanceConfig } from '../config/balance.ts'
import type { TerrainConfig } from '../config/terrain.ts'
import type { RandomState } from '../random/random.ts'
import type { AllCountryNationalIndicators } from '../selectors/countryNationalIndicators.ts'
import type { AllCountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'
import type { MonthlyClosingProjection } from '../systems/monthlyClosing.ts'
import type { ProvinceSize } from '../world/generateProvinces.ts'
import type { DecisionJournal } from './decisionJournal.ts'
import type { GameDate } from './calendar.ts'
import type { AllCountryNationalStates } from './countryNationalState.ts'
import type { Governors } from './governor.ts'
import type { MonthlyClosing } from './monthlyClosing.ts'
import type { CountryId, WorldState } from './world.ts'

export const gameSchemaVersion = 8

export interface GameConfig {
  terrain: TerrainConfig
  provinceSize: ProvinceSize
  balance: BalanceConfig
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
  countryNationalStates: AllCountryNationalStates
  governors: Governors
  decisionJournal: DecisionJournal
  lastMonthlyClosing: MonthlyClosing | null
}

export function copyGameConfig({ terrain, provinceSize, balance }: GameConfig): GameConfig {
  return {
    terrain: { ...terrain, water: { ...terrain.water }, landTargets: { ...terrain.landTargets } },
    provinceSize: { ...provinceSize },
    balance: copyBalanceConfig(balance),
  }
}

export type DeepReadonly<T> = {
  readonly [Key in keyof T]: DeepReadonly<T[Key]>
}

export type GameSnapshot = DeepReadonly<
  Pick<GameState, 'seed' | 'day' | 'revision' | 'selectedPlayerCountryId' | 'world' | 'countryNationalStates' | 'governors' | 'decisionJournal'> & {
    date: GameDate
    countryTerritorialStats: AllCountryTerritorialStats
    countryNationalIndicators: AllCountryNationalIndicators
    lastMonthlyClosing: MonthlyClosingProjection | null
  }
>
