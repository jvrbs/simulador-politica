import type { GameSnapshot } from '../../../engine/model/game.ts'
import { axialToIndex, offsetToAxial } from '../../../engine/world/hexGeometry.ts'
import type { AxialCoord, MapDimensions } from '../../../engine/world/hexGeometry.ts'

export type MapWorld = GameSnapshot['world']

export interface Point {
  readonly x: number
  readonly y: number
}

export interface Bounds {
  readonly minX: number
  readonly maxX: number
  readonly minY: number
  readonly maxY: number
}

export const tileRadius = 1
const sqrt3 = Math.sqrt(3)

export function axialToPoint({ q, r }: AxialCoord, radius = tileRadius): Point {
  return { x: radius * sqrt3 * (q + r / 2), y: radius * 1.5 * r }
}

export function pointToAxial({ x, y }: Point, radius = tileRadius): AxialCoord {
  return { q: (sqrt3 / 3 * x - y / 3) / radius, r: (2 / 3 * y) / radius }
}

export function roundAxial({ q, r }: AxialCoord): AxialCoord {
  const t = -q - r
  let roundedQ = Math.round(q)
  let roundedR = Math.round(r)
  const roundedT = Math.round(t)
  const qError = Math.abs(roundedQ - q)
  const rError = Math.abs(roundedR - r)
  const tError = Math.abs(roundedT - t)

  if (qError > rError && qError > tError) roundedQ = -roundedR - roundedT
  else if (rError > tError) roundedR = -roundedQ - roundedT
  return { q: roundedQ + 0, r: roundedR + 0 }
}

export function hexCorners({ x, y }: Point, radius = tileRadius): readonly Point[] {
  const halfWidth = sqrt3 * radius / 2
  const halfHeight = radius / 2
  // A aresta entre os vértices 0 e 1 é leste. As demais seguem getAxialNeighbors.
  return [
    { x: x + halfWidth, y: y - halfHeight },
    { x: x + halfWidth, y: y + halfHeight },
    { x, y: y + radius },
    { x: x - halfWidth, y: y + halfHeight },
    { x: x - halfWidth, y: y - halfHeight },
    { x, y: y - radius },
  ]
}

export function mapBounds({ width, height }: MapDimensions, radius = tileRadius): Bounds {
  const rightmost = axialToPoint(offsetToAxial({ col: width - 1, row: Math.min(1, height - 1) }), radius)
  const halfWidth = sqrt3 * radius / 2
  return {
    minX: -halfWidth, maxX: rightmost.x + halfWidth,
    minY: -radius, maxY: 1.5 * radius * (height - 1) + radius,
  }
}

export function hexIndexAtPoint(point: Point, dimensions: MapDimensions, radius = tileRadius): number | null {
  const position = roundAxial(pointToAxial(point, radius))
  if (!Number.isSafeInteger(position.q) || !Number.isSafeInteger(position.r)) return null
  return axialToIndex(position, dimensions)
}
