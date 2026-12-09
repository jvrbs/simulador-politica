import type { TerrainConfig } from '../config/terrain.ts'
import type { ProvinceSize } from './generateProvinces.ts'
import { generateProvincialWorld } from './generateProvincialWorld.ts'
import type { ProvincialWorldResult } from './generateProvincialWorld.ts'
import { generateWorldIdentities } from './generateWorldIdentities.ts'
import type { WorldIdentityDiagnostics, WorldIdentityResult } from './generateWorldIdentities.ts'
import { validateWorld } from './validateWorld.ts'
import type { WorldValidationResult } from './validateWorld.ts'

export type GeographicWorldResult =
  | (Extract<ProvincialWorldResult, { ok: true }> & { readonly identityGeneration: WorldIdentityDiagnostics })
  | Extract<ProvincialWorldResult, { ok: false }>
  | { readonly ok: false; readonly stage: 'identities'; readonly failure: Extract<WorldIdentityResult, { ok: false }> }
  | { readonly ok: false; readonly stage: 'validation'; readonly seed: string; readonly failure: Extract<WorldValidationResult, { ok: false }> }

export function generateGeographicWorld(seed: string, terrainConfig?: TerrainConfig, provinceSize?: ProvinceSize): GeographicWorldResult {
  if (typeof seed !== 'string') {
    return { ok: false, stage: 'identities', failure: { ok: false, reason: 'invalid-seed', message: 'A seed deve ser uma string.' } }
  }
  const geographic = generateProvincialWorld(seed, terrainConfig, provinceSize)
  if (!geographic.ok) return geographic
  const identified = generateWorldIdentities(geographic.world, seed)
  if (!identified.ok) return { ok: false, stage: 'identities', failure: identified }
  const validation = validateWorld(identified.world, terrainConfig, provinceSize)
  if (!validation.ok) return { ok: false, stage: 'validation', seed, failure: validation }
  return { ...geographic, world: identified.world, identityGeneration: identified.diagnostics }
}
