import { initialProvinceSize, landTerrains, terrainRules } from '../config/terrain.ts'
import type { Country, CountryId, HexId, HexTile, ProvinceId, WorldState } from '../model/world.ts'
import { createRandom } from '../random/random.ts'
import { axialToIndex, getNeighbors } from './hexGeometry.ts'

export const provinceGeneratorVersion = 1

export interface ProvinceSize {
  readonly min: number
  readonly max: number
}

export interface ProvinceGenerationDiagnostics {
  readonly seed: string
  readonly version: number
  readonly size: ProvinceSize
  readonly provinceCount: number
  readonly landTiles: number
  readonly eligibleTiles: number
  readonly assignedTiles: number
  readonly smallComponents: number
  readonly eligibleComponentsWithLeftovers: number
}

export type ProvinceGenerationResult =
  | { readonly ok: true; readonly world: WorldState; readonly diagnostics: ProvinceGenerationDiagnostics }
  | { readonly ok: false; readonly reason: 'invalid-config' | 'invalid-world' | 'already-subdivided'; readonly message: string }

const positiveInteger = (value: number) => Number.isSafeInteger(value) && value > 0

function readCountries(world: WorldState): Map<CountryId, Country> | null {
  if (!world.countries || typeof world.countries !== 'object' || Array.isArray(world.countries)) return null
  const countries = new Map<CountryId, Country>()
  for (const [key, country] of Object.entries(world.countries)) {
    if (!country || key !== country.id || !key.startsWith('country:') || key.length === 'country:'.length
      || typeof country.name !== 'string' || typeof country.color !== 'string'
      || typeof country.capitalHexId !== 'string') return null
    countries.set(country.id, { ...country })
  }
  return countries.size > 0 ? countries : null
}

function readTerritory(world: WorldState, countries: ReadonlyMap<CountryId, Country>): Map<CountryId, number> | null {
  const ids = new Set<HexId>()
  const capitalIndices = new Map<CountryId, number>()
  for (const [index, tile] of world.tiles.entries()) {
    if (!tile || typeof tile.id !== 'string' || !tile.id.startsWith('hex:') || tile.id.length === 'hex:'.length
      || ids.has(tile.id) || !Number.isSafeInteger(tile.q) || !Number.isSafeInteger(tile.r)
      || axialToIndex(tile, world) !== index) return null
    ids.add(tile.id)
    if (tile.terrain === 'sea') {
      if (tile.countryId !== null || tile.provinceId !== null) return null
    } else {
      const country = countries.get(tile.countryId)
      if (!landTerrains.some((terrain) => terrain === tile.terrain) || !country
        || (tile.provinceId !== null && (typeof tile.provinceId !== 'string'
          || !tile.provinceId.startsWith('province:') || tile.provinceId.length === 'province:'.length))) return null
      if (country.capitalHexId === tile.id) capitalIndices.set(tile.countryId, index)
    }
  }
  return capitalIndices.size === countries.size ? capitalIndices : null
}

function nationalNeighbors(world: WorldState): number[][] {
  return world.tiles.map((tile) => {
    if (tile.terrain === 'sea') return []
    const neighbors = getNeighbors(tile, world)
    if (!neighbors) throw new Error('Posição fora do mundo validado.')
    return neighbors.flatMap((position) => {
      const index = axialToIndex(position, world)
      if (index === null) throw new Error('Vizinho fora do mundo validado.')
      return world.tiles[index].countryId === tile.countryId ? [index] : []
    })
  })
}

function collect(
  start: number, neighbors: readonly number[][], limit: number, available = (index: number) => index >= 0,
): number[] {
  const queue = [start]
  const visited = new Set(queue)
  for (const tile of queue) {
    for (const next of neighbors[tile]) {
      if (queue.length === limit) return queue
      if (!available(next) || visited.has(next)) continue
      visited.add(next)
      queue.push(next)
    }
  }
  return queue
}

function findNationalComponents(
  world: WorldState, neighbors: readonly number[][], capitals: ReadonlyMap<CountryId, number>,
) {
  const visited = new Uint8Array(world.tiles.length)
  const components: { countryId: CountryId; tiles: number[] }[] = []
  const capitalSizes = new Map<CountryId, number>()
  const largestSizes = new Map<CountryId, number>()
  for (const [index, tile] of world.tiles.entries()) {
    if (tile.terrain === 'sea' || visited[index]) continue
    const tiles = collect(index, neighbors, world.tiles.length)
    for (const item of tiles) visited[item] = 1
    const countryId = tile.countryId
    if (tiles.some((item) => item === capitals.get(countryId))) capitalSizes.set(countryId, tiles.length)
    largestSizes.set(countryId, Math.max(largestSizes.get(countryId) ?? 0, tiles.length))
    components.push({ countryId, tiles })
  }
  if (components.some(({ countryId }) => capitalSizes.get(countryId) !== largestSizes.get(countryId))) return null
  return components
}

function subdivideComponent(
  order: readonly number[], neighbors: readonly number[][], groupByTile: Int32Array, groups: number[][], size: ProvinceSize,
): number {
  const target = Math.max(size.min, Math.ceil(order.length / Math.ceil(order.length / size.max)))
  const smallRemainders = new Set<number>()
  const firstGroup = groups.length
  for (const index of order) {
    if (groupByTile[index] >= 0 || smallRemainders.has(index)) continue
    const region = collect(index, neighbors, target, (next) => groupByTile[next] < 0 && !smallRemainders.has(next))
    if (region.length < size.min) {
      for (const tile of region) smallRemainders.add(tile)
      continue
    }
    for (const tile of region) groupByTile[tile] = groups.length
    groups.push(region)
  }

  // A segunda passagem dá às províncias vizinhas a chance de incorporar as sobras.
  const queue = groups.slice(firstGroup).flat()
  for (const tile of queue) {
    const groupIndex = groupByTile[tile]
    for (const next of neighbors[tile]) {
      if (groupByTile[next] >= 0 || groups[groupIndex].length >= size.max) continue
      groupByTile[next] = groupIndex
      groups[groupIndex].push(next)
      queue.push(next)
    }
  }
  return queue.length
}

export function generateProvinces(world: WorldState, seed: string, size: ProvinceSize = initialProvinceSize): ProvinceGenerationResult {
  if (typeof seed !== 'string' || !size || !positiveInteger(size.min) || !positiveInteger(size.max)
    || size.min > size.max || size.max > terrainRules.maxTiles) {
    return { ok: false, reason: 'invalid-config', message: 'Seed ou faixa de tamanho provincial inválida.' }
  }
  if (!world || !positiveInteger(world.width) || !positiveInteger(world.height)
    || world.width * world.height > terrainRules.maxTiles
    || !Array.isArray(world.tiles) || world.tiles.length !== world.width * world.height
    || !world.provinces || typeof world.provinces !== 'object' || Array.isArray(world.provinces)) {
    return { ok: false, reason: 'invalid-world', message: 'Grade ou dicionário de províncias inválido.' }
  }
  const countries = readCountries(world)
  const capitals = countries && readTerritory(world, countries)
  if (!countries || !capitals) {
    return { ok: false, reason: 'invalid-world', message: 'Hexágonos, países ou capitais inválidos.' }
  }
  if (Object.keys(world.provinces).length > 0 || world.tiles.some(({ provinceId }) => provinceId !== null)) {
    return { ok: false, reason: 'already-subdivided', message: 'O mundo já contém dados provinciais.' }
  }
  const neighbors = nationalNeighbors(world)
  const components = findNationalComponents(world, neighbors, capitals)
  if (!components) {
    return { ok: false, reason: 'invalid-world', message: 'Uma capital está fora dos maiores componentes do seu país.' }
  }

  const groupByTile = new Int32Array(world.tiles.length).fill(-1)
  const groups: number[][] = []
  let landTiles = 0
  let eligibleTiles = 0
  let assignedTiles = 0
  let smallComponents = 0
  let eligibleComponentsWithLeftovers = 0
  for (const { tiles, countryId } of components) {
    landTiles += tiles.length
    if (tiles.length < size.min) {
      smallComponents += 1
      continue
    }
    eligibleTiles += tiles.length
    const random = createRandom(JSON.stringify(['province', provinceGeneratorVersion, seed, countryId, tiles[0]]))
    const anchor = tiles[random.nextInt(0, tiles.length - 1)]
    const order = collect(anchor, neighbors, tiles.length).reverse()
    const covered = subdivideComponent(order, neighbors, groupByTile, groups, size)
    assignedTiles += covered
    if (covered < tiles.length) eligibleComponentsWithLeftovers += 1
  }

  const provinces: WorldState['provinces'] = {}
  const ids = groups.map((group, index): ProvinceId => {
    const first = world.tiles[group[0]]
    if (first.terrain === 'sea' || group.length < size.min || group.length > size.max
      || collect(group[0], neighbors, world.tiles.length, (next) => groupByTile[next] === index).length !== group.length) {
      throw new Error('O agrupamento gerou uma província inválida.')
    }
    const id: ProvinceId = `province:${index + 1}`
    provinces[id] = { id, name: `Província ${index + 1}`, countryId: first.countryId }
    return id
  })
  const tiles = world.tiles.map<HexTile>((tile, index) =>
    tile.terrain === 'sea' || groupByTile[index] < 0 ? { ...tile } : { ...tile, provinceId: ids[groupByTile[index]] })
  return {
    ok: true,
    world: {
      width: world.width, height: world.height, tiles, provinces,
      countries: Object.fromEntries(countries),
    },
    diagnostics: {
      seed, version: provinceGeneratorVersion, size: { min: size.min, max: size.max },
      provinceCount: groups.length, landTiles, eligibleTiles, assignedTiles, smallComponents, eligibleComponentsWithLeftovers,
    },
  }
}
