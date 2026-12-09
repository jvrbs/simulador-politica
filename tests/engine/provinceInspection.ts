import type { CountryId, ProvinceId, WorldState } from '../../src/engine/model/world.ts'
import type { ProvinceSize } from '../../src/engine/world/generateProvinces.ts'

function neighborsAt(index: number, width: number, height: number): number[] {
  const col = index % width
  const row = Math.floor(index / width)
  const diagonal = col + (row % 2 === 0 ? -1 : 1)
  return [[col - 1, row], [col + 1, row], [col, row - 1], [diagonal, row - 1], [col, row + 1], [diagonal, row + 1]]
    .filter(([c, r]) => c >= 0 && r >= 0 && c < width && r < height)
    .map(([c, r]) => r * width + c)
}

function componentsOf(indices: readonly number[], neighbors: readonly number[][]): number[][] {
  const unseen = new Set(indices)
  const components: number[][] = []
  for (const index of indices) {
    if (!unseen.delete(index)) continue
    const component = [index]
    for (const current of component) {
      for (const next of neighbors[current]) {
        if (unseen.delete(next)) component.push(next)
      }
    }
    components.push(component)
  }
  return components
}

export function inspectProvinces(world: WorldState, size: ProvinceSize) {
  const neighbors = world.tiles.map((_, index) => neighborsAt(index, world.width, world.height))
  const byCountry = new Map<CountryId, number[]>()
  const byProvince = new Map<ProvinceId, number[]>()
  const violations: string[] = []
  let landTiles = 0
  let assignedTiles = 0
  for (const [index, tile] of world.tiles.entries()) {
    if (tile.terrain === 'sea') {
      if (tile.provinceId !== null) violations.push(`província no mar no índice ${index}`)
      continue
    }
    landTiles += 1
    const countryTiles = byCountry.get(tile.countryId) ?? []
    countryTiles.push(index)
    byCountry.set(tile.countryId, countryTiles)
    if (tile.provinceId === null) continue
    assignedTiles += 1
    const province = world.provinces[tile.provinceId]
    if (!province || province.countryId !== tile.countryId) violations.push(`referência provincial inválida ${tile.id}`)
    const provinceTiles = byProvince.get(tile.provinceId) ?? []
    provinceTiles.push(index)
    byProvince.set(tile.provinceId, provinceTiles)
  }

  const ids = new Set<string>()
  const sizesByCountry = new Map<CountryId, number[]>()
  for (const [key, province] of Object.entries(world.provinces)) {
    if (!province || key !== province.id || ids.has(province.id) || !world.countries[province.countryId]) {
      violations.push(`entidade provincial inválida ${key}`)
      continue
    }
    ids.add(province.id)
    const indices = byProvince.get(province.id) ?? []
    if (indices.length < size.min || indices.length > size.max || componentsOf(indices, neighbors).length !== 1) {
      violations.push(`tamanho ou conectividade inválida ${key}`)
    }
    const sizes = sizesByCountry.get(province.countryId) ?? []
    sizes.push(indices.length)
    sizesByCountry.set(province.countryId, sizes)
  }

  let eligibleTiles = 0
  let smallComponents = 0
  let eligibleComponentsWithLeftovers = 0
  const countries = Array.from(byCountry, ([id, indices]) => {
    for (const component of componentsOf(indices, neighbors)) {
      if (component.length < size.min) {
        smallComponents += 1
        if (component.some((i) => world.tiles[i].provinceId !== null)) violations.push(`província em componente pequeno ${id}`)
      } else {
        eligibleTiles += component.length
        if (component.some((i) => world.tiles[i].provinceId === null)) eligibleComponentsWithLeftovers += 1
        if (component.every((i) => world.tiles[i].provinceId === null)) violations.push(`componente elegível sem província ${id}`)
      }
    }
    const sizes = sizesByCountry.get(id) ?? []
    const unassigned = indices.filter((index) => world.tiles[index].provinceId === null).length
    return { id, area: indices.length, sizes, unassigned }
  })
  return {
    violations, countries, provinceCount: ids.size, landTiles, assignedTiles, eligibleTiles,
    smallComponents, eligibleComponentsWithLeftovers,
  }
}
