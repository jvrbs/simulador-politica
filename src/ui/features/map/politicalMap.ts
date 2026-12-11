import { countryColorRules } from '../../../engine/config/identity.ts'
import { axialToIndex, getAxialNeighbors } from '../../../engine/world/hexGeometry.ts'
import { axialToPoint, hexCorners, mapBounds } from './hexLayout.ts'
import type { MapWorld, Point } from './hexLayout.ts'
import { provinceColors, terrainPalette, unassignedLandColor } from './mapMode.ts'
import type { MapMode } from './mapMode.ts'

interface Segment {
  readonly start: Point
  readonly end: Point
}

export function projectPoliticalMap(world: MapWorld) {
  const edges: Record<'grid' | 'outline' | 'coast' | 'border' | 'province', Segment[]> = {
    grid: [], outline: [], coast: [], border: [], province: [],
  }
  const colors = provinceColors(world)
  const capitalIds = new Set(Object.values(world.countries).map((country) => country?.capitalHexId))
  const capitals: Point[] = []

  const cells = world.tiles.map((tile, index) => {
    const center = axialToPoint(tile)
    const corners = hexCorners(center)
    const fill = tile.countryId === null ? countryColorRules.seaReference : world.countries[tile.countryId]?.color
    if (fill === undefined) throw new Error('Hexágono terrestre sem cor nacional.')
    if (capitalIds.has(tile.id)) capitals.push(center)

    getAxialNeighbors(tile).forEach((position, side) => {
      const neighborIndex = axialToIndex(position, world)
      if (neighborIndex !== null && neighborIndex < index) return
      const edge = { start: corners[side], end: corners[(side + 1) % corners.length] }
      if (neighborIndex === null) {
        edges.outline.push(edge)
        return
      }
      const neighbor = world.tiles[neighborIndex]
      if (tile.countryId === neighbor.countryId) {
        if (tile.provinceId !== neighbor.provinceId) edges.province.push(edge)
        else edges.grid.push(edge)
      }
      else if (tile.countryId === null || neighbor.countryId === null) edges.coast.push(edge)
      else edges.border.push(edge)
    })

    return {
      id: tile.id, countryId: tile.countryId, corners, fill,
      terrainFill: terrainPalette[tile.terrain].color,
      provinceFill: tile.terrain === 'sea' ? terrainPalette.sea.color
        : tile.provinceId === null ? unassignedLandColor : colors.get(tile.provinceId) ?? unassignedLandColor,
      unassigned: tile.terrain !== 'sea' && tile.provinceId === null,
    }
  })

  return { bounds: mapBounds(world), cells, edges, capitals }
}

export type PoliticalMap = ReturnType<typeof projectPoliticalMap>

export function cellFill(cell: PoliticalMap['cells'][number], mode: MapMode): string {
  return mode === 'terrain' ? cell.terrainFill : mode === 'province' ? cell.provinceFill : cell.fill
}
