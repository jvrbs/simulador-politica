import type { Terrain, ProvinceId } from '../../../engine/model/world.ts'
import { axialToIndex, getAxialNeighbors } from '../../../engine/world/hexGeometry.ts'
import type { MapWorld } from './hexLayout.ts'

export type MapMode = 'political' | 'terrain' | 'province'

export const mapModes: Readonly<Record<MapMode, string>> = {
  political: 'Político', terrain: 'Terrenos', province: 'Províncias',
}

export const terrainPalette = {
  field: { label: 'Campo', color: '#A8BC79' },
  forest: { label: 'Floresta', color: '#3F734D' },
  mountain: { label: 'Montanha', color: '#979DA5' },
  desert: { label: 'Deserto', color: '#DBBA7D' },
  sea: { label: 'Mar', color: '#245577' },
} satisfies Record<Terrain, { label: string; color: string }>

export const unassignedLandColor = '#69727C'
const provincePalette = ['#B9A0C8', '#78A8AD', '#CFA17E', '#8DAA79', '#C58F9A', '#889DBE', '#D2C18C', '#9DBFB5']

export function provinceColors(world: MapWorld): ReadonlyMap<ProvinceId, string> {
  const neighbors = new Map<ProvinceId, Set<ProvinceId>>()
  for (const tile of world.tiles) {
    if (tile.provinceId === null) continue
    let adjacent = neighbors.get(tile.provinceId)
    if (!adjacent) {
      adjacent = new Set()
      neighbors.set(tile.provinceId, adjacent)
    }
    for (const position of getAxialNeighbors(tile)) {
      const index = axialToIndex(position, world)
      const other = index === null ? null : world.tiles[index].provinceId
      if (other !== null && other !== tile.provinceId) adjacent.add(other)
    }
  }
  const indices = new Map<ProvinceId, number>()
  const colors = new Map<ProvinceId, string>()
  for (const provinceId of [...neighbors.keys()].sort()) {
    const used = new Set([...neighbors.get(provinceId) ?? []].map((neighbor) => indices.get(neighbor)))
    let colorIndex = 0
    while (used.has(colorIndex)) colorIndex += 1
    indices.set(provinceId, colorIndex)
    colors.set(provinceId, provincePalette[colorIndex] ?? `hsl(${(colorIndex * 137.508) % 360} 38% 62%)`)
  }
  return colors
}
