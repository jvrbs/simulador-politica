import type { TerrainConfig } from '../config/terrain.ts'
import type { HexId, Terrain } from './world.ts'

export interface TerrainTile {
  readonly id: HexId
  readonly q: number
  readonly r: number
  readonly terrain: Terrain
}

export interface TerrainMap {
  readonly width: number
  readonly height: number
  readonly tiles: readonly TerrainTile[]
  readonly generation: {
    readonly seed: string
    readonly version: number
    readonly attempt: number
    readonly settings: Omit<TerrainConfig, 'width' | 'height'>
  }
}
