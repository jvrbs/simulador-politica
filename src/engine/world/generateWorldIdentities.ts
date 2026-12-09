import { nameRules } from '../config/identity.ts'
import { terrainRules } from '../config/terrain.ts'
import type { CountryId, HexId, HexTile, WorldState } from '../model/world.ts'
import { createRandom } from '../random/random.ts'
import { getAllCountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'
import { assignCountryColors } from './countryColors.ts'
import { geographicFallbackCapacity, pickGeographicName } from './geographicNames.ts'
import { axialToIndex, getNeighbors } from './hexGeometry.ts'

export const identityGeneratorVersion = 1

export interface WorldIdentityDiagnostics {
  readonly version: number
  readonly countryCollisions: number
  readonly provinceCollisions: number
  readonly countryFallbacks: number
  readonly provinceFallbacks: number
  readonly overflowCountries: number
}

export type WorldIdentityResult =
  | { readonly ok: true; readonly world: WorldState; readonly diagnostics: WorldIdentityDiagnostics }
  | { readonly ok: false; readonly reason: 'invalid-seed' | 'invalid-world'; readonly message: string }

function readWorldForIdentities(world: WorldState) {
  const { width, height, tiles } = world
  if (!Number.isSafeInteger(width) || width <= 0 || !Number.isSafeInteger(height) || height <= 0
    || width * height > terrainRules.maxTiles || !Array.isArray(tiles) || tiles.length !== width * height) {
    throw new TypeError('Grade territorial inválida.')
  }
  const stats = getAllCountryTerritorialStats(world)
  const countries = Object.values(world.countries).flatMap((country) => country ? [country] : [])
  const provinces = Object.values(world.provinces).flatMap((province) => province ? [province] : [])
  if (countries.length === 0 || countries.length + provinces.length > geographicFallbackCapacity
    || countries.some((country) => !stats[country.id]?.area)) {
    throw new TypeError('As identidades exigem países com território e capacidade de nomes suficiente.')
  }

  const tilesById = new Map<HexId, HexTile>()
  for (const [index, tile] of tiles.entries()) {
    if (typeof tile.id !== 'string' || !tile.id.startsWith('hex:') || tile.id.length === 'hex:'.length
      || tilesById.has(tile.id) || !Number.isSafeInteger(tile.q) || !Number.isSafeInteger(tile.r)
      || axialToIndex(tile, world) !== index) throw new TypeError('Hexágono ou posição inválida.')
    tilesById.set(tile.id, tile)
  }
  if (countries.some(({ id, capitalHexId }) => tilesById.get(capitalHexId)?.countryId !== id)) {
    throw new TypeError('Capital fora do território do país.')
  }
  const byId = (a: { id: string }, b: { id: string }) => a.id < b.id ? -1 : Number(a.id > b.id)
  return { countries: countries.sort(byId), provinces: provinces.sort(byId) }
}

function readCountryBorders(world: WorldState, countryIds: readonly CountryId[]) {
  const graph = new Map(countryIds.map((id) => [id, new Set<CountryId>()]))
  for (const tile of world.tiles) {
    if (tile.terrain === 'sea') continue
    const adjacent = graph.get(tile.countryId)
    const positions = getNeighbors(tile, world)
    if (!adjacent || !positions) throw new Error('País ou hexágono fora do mundo validado.')
    for (const position of positions) {
      const index = axialToIndex(position, world)
      if (index === null) throw new Error('Vizinho fora do mundo validado.')
      const id = world.tiles[index].countryId
      if (id !== null && id !== tile.countryId) adjacent.add(id)
    }
  }
  return graph
}

export function generateWorldIdentities(world: WorldState, seed: string): WorldIdentityResult {
  if (typeof seed !== 'string') return { ok: false, reason: 'invalid-seed', message: 'A seed deve ser uma string.' }
  if (!world) return { ok: false, reason: 'invalid-world', message: 'O mundo territorial está ausente.' }
  let inputs: ReturnType<typeof readWorldForIdentities>
  try {
    inputs = readWorldForIdentities(world)
  } catch (error) {
    if (error instanceof TypeError) return { ok: false, reason: 'invalid-world', message: error.message }
    throw error
  }

  const graph = readCountryBorders(world, inputs.countries.map(({ id }) => id))
  const { colors, overflowCountries } = assignCountryColors(graph, createRandom(JSON.stringify(['identity', identityGeneratorVersion, 'colors', seed])))
  const names = new Set<string>()
  const countries: WorldState['countries'] = {}
  const provinces: WorldState['provinces'] = {}
  let countryCollisions = 0
  let provinceCollisions = 0
  let countryFallbacks = 0
  let provinceFallbacks = 0

  for (const [index, country] of inputs.countries.entries()) {
    const random = createRandom(JSON.stringify(['identity', identityGeneratorVersion, 'country', seed, country.id]))
    const candidate = pickGeographicName(nameRules.countryStarts, random, names, index)
    const color = colors.get(country.id)
    if (!color) throw new Error('País sem cor após a atribuição.')
    countries[country.id] = { ...country, name: candidate.name, color: color.hex }
    countryCollisions += candidate.collisions
    countryFallbacks += Number(candidate.fallback)
  }
  for (const [index, province] of inputs.provinces.entries()) {
    const random = createRandom(JSON.stringify(['identity', identityGeneratorVersion, 'province', seed, province.id]))
    const candidate = pickGeographicName(nameRules.provinceStarts, random, names, inputs.countries.length + index)
    provinces[province.id] = { ...province, name: candidate.name }
    provinceCollisions += candidate.collisions
    provinceFallbacks += Number(candidate.fallback)
  }

  return {
    ok: true,
    world: { width: world.width, height: world.height, tiles: world.tiles.map((tile) => ({ ...tile })), countries, provinces },
    diagnostics: { version: identityGeneratorVersion, countryCollisions, provinceCollisions, countryFallbacks, provinceFallbacks, overflowCountries },
  }
}
