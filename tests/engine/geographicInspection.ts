import { countryColorRules } from '../../src/engine/config/identity.ts'
import type { CountryId, WorldState } from '../../src/engine/model/world.ts'
import { getAllCountryTerritorialStats } from '../../src/engine/selectors/countryTerritorialStats.ts'

function rgbDistance(a: string, b: string): number {
  const channels = [1, 3, 5]
  return Math.hypot(...channels.map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)))
}

export function inspectGeography(world: WorldState) {
  const stats = getAllCountryTerritorialStats(world)
  const violations: string[] = []
  const names = new Set<string>()
  const colors = new Set<string>()
  const presentNames: string[] = []
  const seaDistances: number[] = []
  const adjacentDistances: number[] = []
  const borders = new Set<string>()
  const totals = { field: 0, forest: 0, mountain: 0, desert: 0 }

  for (const entity of [...Object.values(world.countries), ...Object.values(world.provinces)]) {
    if (!entity) continue
    const key = entity.name.normalize('NFC').toLowerCase()
    if (names.has(key) || !/^\p{L}{6,12}$/u.test(entity.name) || entity.name !== entity.name.normalize('NFC')) {
      violations.push(`nome inválido ${entity.id}`)
    }
    names.add(key)
    presentNames.push(entity.name)
  }
  for (const country of Object.values(world.countries)) {
    if (!country) continue
    const hex = country.color.toUpperCase()
    if (colors.has(hex) || !/^#[0-9A-F]{6}$/.test(hex)) violations.push(`cor inválida ${country.id}`)
    colors.add(hex)
    seaDistances.push(rgbDistance(hex, countryColorRules.seaReference))
  }

  function measureBorder(a: CountryId, b: CountryId) {
    if (a === b) return
    const pair = JSON.stringify([a, b].sort())
    const first = world.countries[a]
    const second = world.countries[b]
    if (!first || !second || borders.has(pair)) return
    borders.add(pair)
    adjacentDistances.push(rgbDistance(first.color, second.color))
  }

  // Conta terrenos diretamente e verifica fronteiras com vizinhança em offset.
  for (const [index, tile] of world.tiles.entries()) {
    if (tile.terrain === 'sea') continue
    totals[tile.terrain] += 1
    const col = index % world.width
    const row = Math.floor(index / world.width)
    const diagonal = col + (row % 2 === 0 ? -1 : 1)
    for (const [c, r] of [[col + 1, row], [col, row + 1], [diagonal, row + 1]]) {
      if (c < 0 || c >= world.width || r >= world.height) continue
      const neighbor = world.tiles[r * world.width + c]
      if (neighbor.countryId !== null) measureBorder(tile.countryId, neighbor.countryId)
    }
  }
  const sum = { field: 0, forest: 0, mountain: 0, desert: 0, area: 0, food: 0, materials: 0, provinces: 0, unassigned: 0 }
  const countries = Object.values(stats).flatMap((country) => country ? [country] : [])
  for (const country of countries) {
    for (const terrain of ['field', 'forest', 'mountain', 'desert'] as const) sum[terrain] += country.terrainCounts[terrain]
    sum.area += country.area
    sum.food += country.foodPotential
    sum.materials += country.materialPotential
    sum.provinces += country.provinceCount
    sum.unassigned += country.unassignedLand
  }
  if (sum.field !== totals.field || sum.forest !== totals.forest || sum.mountain !== totals.mountain || sum.desert !== totals.desert
    || sum.area !== Object.values(totals).reduce((a, b) => a + b, 0)
    || sum.food !== 10 * totals.field || sum.materials !== 8 * totals.forest + 12 * totals.mountain
    || sum.provinces !== Object.keys(world.provinces).length
    || sum.unassigned !== world.tiles.filter((tile) => tile.terrain !== 'sea' && tile.provinceId === null).length) {
    violations.push('conservação de contagens e potencial')
  }
  return { violations, countries, stats, names: presentNames, adjacentDistances, seaDistances }
}
