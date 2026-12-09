import { terrainRules } from '../config/terrain.ts'
import type { Terrain } from '../model/world.ts'

export interface TerrainMetrics {
  readonly counts: Readonly<Record<Terrain, number>>
  readonly landComponents: readonly number[]
  readonly largestSeaComponent: number
  readonly smallIslandShare: number
  readonly sameBiomeEdgeShare: number
  readonly territorialCapacity: number
}

export function measureTerrain(
  terrains: readonly Terrain[],
  neighbors: readonly (readonly number[])[],
  landTilesPerCountry: number,
): TerrainMetrics {
  const counts: Record<Terrain, number> = { field: 0, forest: 0, mountain: 0, desert: 0, sea: 0 }
  const landComponents: number[] = []
  const visited = new Uint8Array(terrains.length)
  let largestSeaComponent = 0
  let landEdges = 0
  let sameBiomeEdges = 0

  for (const [index, terrain] of terrains.entries()) {
    counts[terrain] += 1
    const isSea = terrain === 'sea'
    if (!isSea) {
      for (const neighbor of neighbors[index]) {
        if (neighbor <= index || terrains[neighbor] === 'sea') continue
        landEdges += 1
        if (terrain === terrains[neighbor]) sameBiomeEdges += 1
      }
    }
    if (visited[index]) continue

    const component = [index]
    visited[index] = 1
    for (const tile of component) {
      for (const neighbor of neighbors[tile]) {
        if (visited[neighbor] || (terrains[neighbor] === 'sea') !== isSea) continue
        visited[neighbor] = 1
        component.push(neighbor)
      }
    }
    if (isSea) {
      largestSeaComponent = Math.max(largestSeaComponent, component.length)
    } else {
      landComponents.push(component.length)
    }
  }

  landComponents.sort((a, b) => b - a)
  const smallIslandTiles = landComponents
    .filter((size) => size <= terrainRules.smallIslandMaxTiles)
    .reduce((total, size) => total + size, 0)
  return {
    counts,
    landComponents,
    largestSeaComponent,
    smallIslandShare: smallIslandTiles / (terrains.length - counts.sea),
    sameBiomeEdgeShare: landEdges === 0 ? 0 : sameBiomeEdges / landEdges,
    territorialCapacity: landComponents.reduce((sum, size) => sum + Math.floor(size / landTilesPerCountry), 0),
  }
}
