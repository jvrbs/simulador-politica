import { territoryGeneratorVersion } from './world/distributeCountries.ts'
import { provinceGeneratorVersion } from './world/generateProvinces.ts'
import { terrainGeneratorVersion } from './world/generateTerrain.ts'
import { identityGeneratorVersion } from './world/generateWorldIdentities.ts'

export const engineVersion = '0.0.0'
export const generatorVersion = `terrain-${terrainGeneratorVersion}.territory-${territoryGeneratorVersion}.province-${provinceGeneratorVersion}.identity-${identityGeneratorVersion}`
export const rulesVersion = '1'
