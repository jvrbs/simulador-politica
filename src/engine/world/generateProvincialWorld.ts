import type { TerrainConfig } from '../config/terrain.ts'
import { generateProvinces } from './generateProvinces.ts'
import type { ProvinceGenerationDiagnostics, ProvinceGenerationResult, ProvinceSize } from './generateProvinces.ts'
import { generateTerritorialWorld } from './generateTerritorialWorld.ts'
import type { TerritorialWorldResult } from './generateTerritorialWorld.ts'

export type ProvincialWorldResult =
  | (Extract<TerritorialWorldResult, { ok: true }> & { readonly provinceGeneration: ProvinceGenerationDiagnostics })
  | { readonly ok: false; readonly stage: 'territorial'; readonly failure: Extract<TerritorialWorldResult, { ok: false }> }
  | { readonly ok: false; readonly stage: 'provincial'; readonly failure: Extract<ProvinceGenerationResult, { ok: false }> }

export function generateProvincialWorld(seed: string, terrainConfig?: TerrainConfig, provinceSize?: ProvinceSize): ProvincialWorldResult {
  const territorial = generateTerritorialWorld(seed, terrainConfig)
  if (!territorial.ok) return { ok: false, stage: 'territorial', failure: territorial }
  const provincial = generateProvinces(territorial.world, seed, provinceSize)
  if (!provincial.ok) return { ok: false, stage: 'provincial', failure: provincial }
  return { ...territorial, world: provincial.world, provinceGeneration: provincial.diagnostics }
}
