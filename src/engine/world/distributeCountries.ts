import { landTerrains, terrainRules } from '../config/terrain.ts'
import { territoryRules } from '../config/territory.ts'
import type { TerritoryConfig } from '../config/territory.ts'
import type { TerrainMap, TerrainTile } from '../model/terrain.ts'
import type { CountryId, HexTile, WorldState } from '../model/world.ts'
import { createRandom } from '../random/random.ts'
import { terrainGeneratorVersion } from './generateTerrain.ts'
import { axialToIndex, getNeighbors } from './hexGeometry.ts'
import { allocateCountrySlots, assignSecondaryTerritories, expandTerritories, findLandComponents } from './territorialPartition.ts'

export const territoryGeneratorVersion = 1

type RejectionDetail =
  | { readonly reason: 'minimum-area' | 'minimum-fields' | 'disconnected-main'; readonly countryId: CountryId; readonly actual: number }
  | { readonly reason: 'secondary-too-large'; readonly size: number }

interface TerritoryRejection {
  readonly attempt: number
  readonly detail: RejectionDetail
}

export type TerritoryResult =
  | { readonly ok: true; readonly world: WorldState; readonly version: number; readonly attempt: number; readonly rejections: readonly TerritoryRejection[] }
  | { readonly ok: false; readonly reason: 'invalid-config' | 'invalid-terrain'; readonly message: string }
  | { readonly ok: false; readonly reason: 'terrain-infeasible'; readonly seed: string; readonly capacity: number; readonly required: number }
  | { readonly ok: false; readonly reason: 'attempts-exhausted'; readonly seed: string; readonly attempts: number; readonly rejections: readonly TerritoryRejection[] }

const positiveInteger = (value: number) => Number.isSafeInteger(value) && value > 0
const countryId = (index: number): CountryId => `country:${index + 1}`

function validRequirements(config: Omit<TerritoryConfig, 'maxAttempts'>): boolean {
  return !!config
    && positiveInteger(config.countryCount)
    && positiveInteger(config.landTilesPerCountry)
    && positiveInteger(config.fieldTilesPerCountry)
}

function validConfig(config: TerritoryConfig): boolean {
  return validRequirements(config)
    && positiveInteger(config.maxAttempts)
    && config.maxAttempts <= territoryRules.maxAttempts
}

function validTerrainMap(map: TerrainMap): boolean {
  if (!map || !positiveInteger(map.width) || !positiveInteger(map.height)) return false
  const size = map.width * map.height
  if (size > terrainRules.maxTiles || !Array.isArray(map.tiles) || map.tiles.length !== size) return false
  const generation = map.generation
  if (!generation || typeof generation.seed !== 'string' || generation.version !== terrainGeneratorVersion
    || !positiveInteger(generation.attempt) || !validRequirements(generation.settings)
    || !positiveInteger(generation.settings.maxAttempts) || generation.settings.maxAttempts > terrainRules.maxAttempts
    || generation.attempt > generation.settings.maxAttempts) return false

  const ids = new Set<string>()
  for (const [index, tile] of map.tiles.entries()) {
    if (!tile || typeof tile.id !== 'string' || !tile.id.startsWith('hex:') || tile.id.length === 'hex:'.length
      || ids.has(tile.id) || !Number.isSafeInteger(tile.q) || !Number.isSafeInteger(tile.r)
      || axialToIndex(tile, map) !== index
      || (tile.terrain !== 'sea' && !landTerrains.some((terrain) => terrain === tile.terrain))) return false
    ids.add(tile.id)
  }
  return true
}

function buildNeighbors(map: TerrainMap): number[][] {
  return map.tiles.map((tile) => {
    const positions = getNeighbors(tile, map)
    if (!positions) throw new Error('Posição fora do mapa territorial validado.')
    return positions.map((position) => {
      const index = axialToIndex(position, map)
      if (index === null) throw new Error('Vizinho fora do mapa territorial validado.')
      return index
    })
  })
}

function checkMainTerritories(
  main: readonly number[][], map: TerrainMap, config: TerritoryConfig,
  neighbors: readonly number[][], owners: Int32Array,
): RejectionDetail | null {
  const visited = new Uint8Array(map.tiles.length)
  for (const [index, tiles] of main.entries()) {
    if (tiles.length < config.landTilesPerCountry) {
      return { reason: 'minimum-area', countryId: countryId(index), actual: tiles.length }
    }
    const connected = [tiles[0]]
    visited[tiles[0]] = 1
    let fields = 0
    for (const current of connected) {
      if (map.tiles[current].terrain === 'field') fields += 1
      for (const next of neighbors[current]) {
        if (owners[next] !== index || visited[next]) continue
        visited[next] = 1
        connected.push(next)
      }
    }
    if (connected.length !== tiles.length) {
      return { reason: 'disconnected-main', countryId: countryId(index), actual: connected.length }
    }
    if (fields < config.fieldTilesPerCountry) {
      return { reason: 'minimum-fields', countryId: countryId(index), actual: fields }
    }
  }
  return null
}

function chooseCapital(main: readonly number[], tiles: readonly TerrainTile[]): TerrainTile {
  let totalQ = 0
  let totalR = 0
  for (const index of main) {
    totalQ += tiles[index].q
    totalR += tiles[index].r
  }
  const ranked = main.map((index) => {
    const { q, r, terrain } = tiles[index]
    // Distância ao centroide multiplicada pela área, para empates exatos em inteiros.
    const dq = q * main.length - totalQ
    const dr = r * main.length - totalR
    return {
      index,
      distance: Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)),
      harsh: terrain === 'mountain' || terrain === 'desert',
      field: terrain === 'field',
    }
  })
  ranked.sort((a, b) => Number(a.harsh) - Number(b.harsh) || a.distance - b.distance
    || Number(b.field) - Number(a.field) || a.index - b.index)
  return tiles[ranked[0].index]
}

function makeWorld(map: TerrainMap, main: readonly number[][], owners: Int32Array): WorldState {
  const countries: WorldState['countries'] = {}
  for (const [index, territory] of main.entries()) {
    const id = countryId(index)
    countries[id] = {
      id,
      name: `País ${index + 1}`,
      color: territoryRules.provisionalColor,
      capitalHexId: chooseCapital(territory, map.tiles).id,
    }
  }
  const tiles = map.tiles.map<HexTile>(({ id, q, r, terrain }, index) => {
    if (terrain === 'sea') return { id, q, r, terrain, countryId: null, provinceId: null }
    if (owners[index] < 0) throw new Error('Terra sem proprietário após a distribuição.')
    return { id, q, r, terrain, countryId: countryId(owners[index]), provinceId: null }
  })
  return { width: map.width, height: map.height, tiles, countries, provinces: {} }
}

export function distributeCountries(map: TerrainMap, config?: TerritoryConfig): TerritoryResult {
  if (config !== undefined && !validConfig(config)) {
    return { ok: false, reason: 'invalid-config', message: 'Configuração territorial inválida.' }
  }
  if (!validTerrainMap(map)) {
    return { ok: false, reason: 'invalid-terrain', message: 'Grade, terreno ou metadados incompatíveis.' }
  }
  const { seed, settings } = map.generation
  if (config && (config.countryCount !== settings.countryCount || config.landTilesPerCountry !== settings.landTilesPerCountry
    || config.fieldTilesPerCountry !== settings.fieldTilesPerCountry)) {
    return { ok: false, reason: 'invalid-terrain', message: 'O mapa foi preparado com outros requisitos territoriais.' }
  }
  const rules = config ?? { ...settings, maxAttempts: territoryRules.maxAttempts }
  const neighbors = buildNeighbors(map)
  const components = findLandComponents(map, neighbors)
  const { capacity, slots } = allocateCountrySlots(components, rules)
  if (capacity < rules.countryCount) {
    return { ok: false, reason: 'terrain-infeasible', seed, capacity, required: rules.countryCount }
  }

  const rejections: TerritoryRejection[] = []
  for (let attempt = 1; attempt <= rules.maxAttempts; attempt += 1) {
    const random = createRandom(JSON.stringify([
      'territory', territoryGeneratorVersion, map.generation.version, seed, map.generation.attempt, attempt,
    ]))
    const { owners, main } = expandTerritories(map, neighbors, components, slots, random, attempt % 2 === 0)
    const violation = checkMainTerritories(main, map, rules, neighbors, owners)
    if (violation) {
      rejections.push({ attempt, detail: violation })
      continue
    }
    const uncovered = assignSecondaryTerritories(owners, main, components, slots, neighbors)
    if (uncovered !== null) {
      rejections.push({ attempt, detail: { reason: 'secondary-too-large', size: uncovered } })
      continue
    }
    return { ok: true, world: makeWorld(map, main, owners), version: territoryGeneratorVersion, attempt, rejections }
  }
  return { ok: false, reason: 'attempts-exhausted', seed, attempts: rules.maxAttempts, rejections }
}
