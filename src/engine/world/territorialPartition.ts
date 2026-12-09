import type { TerritoryConfig } from '../config/territory.ts'
import type { TerrainMap } from '../model/terrain.ts'
import type { Random } from '../random/random.ts'

export interface LandComponent {
  readonly tiles: readonly number[]
  readonly fields: number
}

export function findLandComponents(map: TerrainMap, neighbors: readonly number[][]): LandComponent[] {
  const visited = new Uint8Array(map.tiles.length)
  const components: LandComponent[] = []
  for (const [index, tile] of map.tiles.entries()) {
    if (tile.terrain === 'sea' || visited[index]) continue
    const tiles = [index]
    let fields = 0
    visited[index] = 1
    for (const current of tiles) {
      if (map.tiles[current].terrain === 'field') fields += 1
      for (const next of neighbors[current]) {
        if (visited[next] || map.tiles[next].terrain === 'sea') continue
        visited[next] = 1
        tiles.push(next)
      }
    }
    components.push({ tiles, fields })
  }
  return components
}

export function allocateCountrySlots(components: readonly LandComponent[], config: TerritoryConfig) {
  const slots = components.map(() => 0)
  const capacities = components.map(({ tiles, fields }) => Math.min(
    Math.floor(tiles.length / Math.max(config.landTilesPerCountry, config.fieldTilesPerCountry)),
    Math.floor(fields / config.fieldTilesPerCountry),
  ))
  const capacity = capacities.reduce((sum, count) => sum + count, 0)
  if (capacity < config.countryCount) return { capacity, slots }

  for (let country = 0; country < config.countryCount; country += 1) {
    let best = 0
    let bestScore = -1
    for (const [index, { tiles }] of components.entries()) {
      if (slots[index] >= capacities[index]) continue
      // Favorece mais espaço por país, sem definir cotas individuais de área.
      const score = tiles.length / (slots[index] + 1)
      if (score <= bestScore) continue
      best = index
      bestScore = score
    }
    slots[best] += 1
  }
  return { capacity, slots }
}

function selectOrigins(
  component: LandComponent,
  count: number,
  map: TerrainMap,
  neighbors: readonly number[][],
  random: Random,
  preferFields: boolean,
): number[] {
  const origins: number[] = []
  const distances = new Int32Array(map.tiles.length).fill(map.tiles.length)
  const candidates = preferFields ? component.tiles.filter((tile) => map.tiles[tile].terrain === 'field') : component.tiles
  while (origins.length < count) {
    let farthest = -1
    const ties: number[] = []
    for (const tile of candidates) {
      if (distances[tile] > farthest) {
        farthest = distances[tile]
        ties.length = 0
      }
      if (distances[tile] === farthest) ties.push(tile)
    }
    const origin = ties[random.nextInt(0, ties.length - 1)]
    origins.push(origin)
    if (origins.length === count) break

    // Atualiza a distância até a origem mais próxima, percorrendo apenas terra.
    const pending = [origin]
    distances[origin] = 0
    for (const current of pending) {
      const nextDistance = distances[current] + 1
      for (const next of neighbors[current]) {
        if (map.tiles[next].terrain === 'sea' || distances[next] <= nextDistance) continue
        distances[next] = nextDistance
        pending.push(next)
      }
    }
  }
  return origins
}

export function expandTerritories(
  map: TerrainMap,
  neighbors: readonly number[][],
  components: readonly LandComponent[],
  slots: readonly number[],
  random: Random,
  preferFields: boolean,
) {
  const owners = new Int32Array(map.tiles.length).fill(-1)
  const main: number[][] = []
  for (const [index, component] of components.entries()) {
    if (slots[index] === 0) continue
    const origins = selectOrigins(component, slots[index], map, neighbors, random, preferFields)
    for (const origin of origins) {
      owners[origin] = main.length
      main.push([origin])
    }
    const pending = [...origins]
    for (const tile of pending) {
      const owner = owners[tile]
      for (const next of neighbors[tile]) {
        if (owners[next] >= 0 || map.tiles[next].terrain === 'sea') continue
        owners[next] = owner
        main[owner].push(next)
        pending.push(next)
      }
    }
  }
  return { owners, main }
}

export function assignSecondaryTerritories(
  owners: Int32Array,
  main: readonly number[][],
  components: readonly LandComponent[],
  slots: readonly number[],
  neighbors: readonly number[][],
): number | null {
  // Consulta somente os territórios principais, inclusive após atribuir outras ilhas.
  const mainOwners = owners.slice()
  for (const [index, { tiles }] of components.entries()) {
    if (slots[index] !== 0) continue
    const visited = new Set(tiles)
    let frontier = [...tiles]
    let owner = -1
    while (frontier.length > 0 && owner < 0) {
      const nextFrontier: number[] = []
      for (const tile of frontier) {
        const candidate = mainOwners[tile]
        if (candidate >= 0 && main[candidate].length >= tiles.length && (owner < 0 || candidate < owner)) {
          owner = candidate
        }
        for (const next of neighbors[tile]) {
          if (visited.has(next)) continue
          visited.add(next)
          nextFrontier.push(next)
        }
      }
      frontier = nextFrontier
    }
    if (owner < 0) return tiles.length
    for (const tile of tiles) owners[tile] = owner
  }
  return null
}
