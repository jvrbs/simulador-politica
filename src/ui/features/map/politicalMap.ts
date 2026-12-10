import { countryColorRules } from '../../../engine/config/identity.ts'
import { axialToIndex, getAxialNeighbors } from '../../../engine/world/hexGeometry.ts'
import { axialToPoint, hexCorners, mapBounds } from './hexLayout.ts'
import type { MapWorld, Point } from './hexLayout.ts'

interface Segment {
  readonly start: Point
  readonly end: Point
}

export function projectPoliticalMap(world: MapWorld) {
  const edges: Record<'grid' | 'outline' | 'coast' | 'border', Segment[]> = {
    grid: [], outline: [], coast: [], border: [],
  }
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
      if (tile.countryId === neighbor.countryId) edges.grid.push(edge)
      else if (tile.countryId === null || neighbor.countryId === null) edges.coast.push(edge)
      else edges.border.push(edge)
    })

    return { corners, fill }
  })

  return { bounds: mapBounds(world), cells, edges, capitals }
}

export type PoliticalMap = ReturnType<typeof projectPoliticalMap>
