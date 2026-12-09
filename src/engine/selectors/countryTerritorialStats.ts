import { foodPotentialPerTile, materialPotentialPerTile } from '../config/terrainPotential.ts'
import type { LandTerrain } from '../config/terrain.ts'
import type { CountryId, ProvinceId, WorldState } from '../model/world.ts'

export interface CountryTerritorialStats {
  area: number
  terrainCounts: Record<LandTerrain, number>
  provinceCount: number
  unassignedLand: number
  foodPotential: number
  materialPotential: number
}

export type AllCountryTerritorialStats = Partial<Record<CountryId, CountryTerritorialStats>>

export function getAllCountryTerritorialStats(world: WorldState): AllCountryTerritorialStats {
  if (!world || !Array.isArray(world.tiles)
    || !world.countries || typeof world.countries !== 'object' || Array.isArray(world.countries)
    || !world.provinces || typeof world.provinces !== 'object' || Array.isArray(world.provinces)) {
    throw new TypeError('O mundo precisa de hexágonos e dicionários de países e províncias.')
  }
  const result: AllCountryTerritorialStats = {}
  for (const [key, country] of Object.entries(world.countries)) {
    if (!country || country.id !== key || !key.startsWith('country:') || key.length === 'country:'.length) {
      throw new TypeError('Referência de país inválida.')
    }
    result[country.id] = {
      area: 0, terrainCounts: { field: 0, forest: 0, mountain: 0, desert: 0 },
      provinceCount: 0, unassignedLand: 0, foodPotential: 0, materialPotential: 0,
    }
  }

  const provincesSeen = new Set<ProvinceId>()
  for (const tile of world.tiles) {
    if (!tile) throw new TypeError('Hexágono ausente no mapa.')
    if (tile.terrain === 'sea') {
      if (tile.countryId !== null || tile.provinceId !== null) throw new TypeError('Mar com proprietário.')
      continue
    }
    const stats = typeof tile.countryId === 'string' && Object.hasOwn(result, tile.countryId) ? result[tile.countryId] : undefined
    if (!stats || typeof tile.terrain !== 'string' || !Object.hasOwn(stats.terrainCounts, tile.terrain)) {
      throw new TypeError('Hexágono terrestre sem país ou terreno válido.')
    }
    stats.area += 1
    stats.terrainCounts[tile.terrain] += 1
    stats.foodPotential += foodPotentialPerTile[tile.terrain]
    stats.materialPotential += materialPotentialPerTile[tile.terrain]
    if (tile.provinceId === null) {
      stats.unassignedLand += 1
      continue
    }
    const province = typeof tile.provinceId === 'string' && Object.hasOwn(world.provinces, tile.provinceId)
      ? world.provinces[tile.provinceId] : undefined
    if (!province || province.id !== tile.provinceId || province.countryId !== tile.countryId
      || typeof province.id !== 'string' || !province.id.startsWith('province:') || province.id.length === 'province:'.length) {
      throw new TypeError('Referência de província inválida.')
    }
    if (!provincesSeen.has(tile.provinceId)) {
      provincesSeen.add(tile.provinceId)
      stats.provinceCount += 1
    }
  }
  if (provincesSeen.size !== Object.keys(world.provinces).length) throw new TypeError('Província sem hexágonos.')
  return result
}

export function getCountryTerritorialStats(world: WorldState, countryId: CountryId): CountryTerritorialStats | null {
  if (typeof countryId !== 'string' || !countryId.startsWith('country:') || countryId.length === 'country:'.length) {
    throw new TypeError('Identificador de país inválido.')
  }
  const stats = getAllCountryTerritorialStats(world)
  return Object.hasOwn(stats, countryId) ? stats[countryId] ?? null : null
}
