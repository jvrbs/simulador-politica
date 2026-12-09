import type { TerrainMap } from '../../src/engine/model/terrain.ts'
import type { CountryId, WorldState } from '../../src/engine/model/world.ts'

// Referência em offset por paridade, independente das funções axiais do motor.
function adjacentIndices(index: number, { width, height }: WorldState): number[] {
  const col = index % width
  const row = Math.floor(index / width)
  const diagonal = col + (row % 2 ? 1 : -1)
  return [
    [col - 1, row], [col + 1, row], [col, row - 1],
    [diagonal, row - 1], [col, row + 1], [diagonal, row + 1],
  ].filter(([c, r]) => c >= 0 && c < width && r >= 0 && r < height)
    .map(([c, r]) => r * width + c)
}

export function inspectTerritories(world: WorldState, terrain: TerrainMap) {
  const violations: string[] = []
  const settings = terrain.generation.settings
  const byOwner = new Map<CountryId, number[]>()
  const ids = new Set<string>()
  if (world.width !== terrain.width || world.height !== terrain.height || world.tiles.length !== terrain.tiles.length) {
    violations.push('tamanho')
  }
  if (Object.keys(world.countries).length !== settings.countryCount) violations.push('quantidade de países')
  if (Object.keys(world.provinces).length !== 0) violations.push('províncias')
  for (const [index, tile] of world.tiles.entries()) {
    const source = terrain.tiles[index]
    if (source?.id !== tile.id || source.q !== tile.q || source.r !== tile.r || source.terrain !== tile.terrain
      || ids.has(tile.id) || tile.provinceId !== null) {
      violations.push(`hexágono ${index}`)
    }
    ids.add(tile.id)
    if (tile.terrain === 'sea') {
      if (tile.countryId !== null) violations.push(`mar com dono ${index}`)
      continue
    }
    if (tile.countryId === null || !world.countries[tile.countryId]) {
      violations.push(`terra sem dono válido ${index}`)
      continue
    }
    const tileIndices = byOwner.get(tile.countryId) ?? []
    tileIndices.push(index)
    byOwner.set(tile.countryId, tileIndices)
  }

  const countryIds = new Set<string>()
  const countries = Object.entries(world.countries).flatMap(([key, country]) => {
    if (!country || key !== country.id || countryIds.has(country.id)) {
      violations.push(`id incompatível ${key}`)
      return []
    }
    countryIds.add(country.id)
    const indices = byOwner.get(country.id) ?? []
    const counts = { field: 0, forest: 0, mountain: 0, desert: 0 }
    let coastal = false
    for (const index of indices) {
      const terrain = world.tiles[index].terrain
      if (terrain !== 'sea') counts[terrain] += 1
      if (adjacentIndices(index, world).some((next) => world.tiles[next].terrain === 'sea')) coastal = true
    }

    const remaining = new Set(indices)
    const components: number[][] = []
    for (const index of indices) {
      if (!remaining.delete(index)) continue
      const component = [index]
      for (const current of component) {
        for (const neighbor of adjacentIndices(current, world)) {
          if (remaining.delete(neighbor)) component.push(neighbor)
        }
      }
      components.push(component)
    }

    const capitalIndex = indices.find((index) => world.tiles[index].id === country.capitalHexId)
    const main = capitalIndex === undefined ? undefined : components.find((tiles) => tiles.includes(capitalIndex))
    if (capitalIndex === undefined || !main) {
      violations.push(`capital inválida ${key}`)
      return []
    }
    if (main.length < settings.landTilesPerCountry || components.some((component) => component.length > main.length)) {
      violations.push(`território principal ${key}`)
    }
    if (main.filter((index) => world.tiles[index].terrain === 'field').length < settings.fieldTilesPerCountry) {
      violations.push(`campos no território principal ${key}`)
    }

    let perimeter = 0
    let open = false
    const borders = new Set<CountryId>()
    for (const index of main) {
      const neighbors = adjacentIndices(index, world)
      perimeter += 6 - neighbors.filter((next) => world.tiles[next].countryId === country.id).length
      if (neighbors.length < 6) open = true
      for (const neighbor of neighbors) {
        const other = world.tiles[neighbor].countryId
        if (other === null) open = true
        else if (other !== country.id) borders.add(other)
      }
    }
    const capital = world.tiles[capitalIndex]
    if (capital.terrain === 'desert' || capital.terrain === 'mountain') {
      violations.push(`capital em terreno improdutivo ${key}`)
    }
    return [{
      id: country.id, area: indices.length, counts, coastal, capital,
      components: components.map((component) => component.length).sort((a, b) => b - a),
      compactness: 6 * Math.PI * Math.sqrt(3) * main.length / perimeter ** 2,
      enclave: !open && borders.size === 1,
    }]
  })
  return { countries, violations }
}
