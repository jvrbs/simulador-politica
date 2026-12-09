export interface AxialCoord {
  readonly q: number
  readonly r: number
}

export interface OffsetCoord {
  readonly col: number
  readonly row: number
}

export interface MapDimensions {
  readonly width: number
  readonly height: number
}

const maxArrayLength = 2 ** 32 - 1

// Leste, sudeste, sudoeste, oeste, noroeste e nordeste, em sentido horário.
const axialDirections = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
] as const

function safeInteger(value: number): number {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError('A geometria exige inteiros seguros.')
  }
  return value
}

function mapSize({ width, height }: MapDimensions): number {
  if (safeInteger(width) <= 0 || safeInteger(height) <= 0) {
    throw new RangeError('As dimensões do mapa devem ser positivas.')
  }
  const size = width * height
  if (size > maxArrayLength) {
    throw new RangeError('O mapa excede o comprimento máximo de um array.')
  }
  return size
}

function containsAxial({ q, r }: AxialCoord, { width, height }: MapDimensions): boolean {
  // Testa a faixa axial da linha sem somar o deslocamento a um q possivelmente extremo.
  const firstQ = -Math.floor(r / 2)
  return r >= 0 && r < height && q >= firstQ && q < firstQ + width
}

function rowMajorIndex({ col, row }: OffsetCoord, width: number): number {
  return row * width + col
}

export function offsetToAxial({ col, row }: OffsetCoord): AxialCoord {
  const q = safeInteger(col) - Math.floor(safeInteger(row) / 2)
  return { q: safeInteger(q), r: row }
}

export function axialToOffset({ q, r }: AxialCoord): OffsetCoord {
  const col = safeInteger(q) + Math.floor(safeInteger(r) / 2)
  return { col: safeInteger(col), row: r }
}

export function offsetToIndex(position: OffsetCoord, dimensions: MapDimensions): number | null {
  mapSize(dimensions)
  const { col, row } = position
  safeInteger(col)
  safeInteger(row)
  if (col < 0 || col >= dimensions.width || row < 0 || row >= dimensions.height) return null
  return rowMajorIndex(position, dimensions.width)
}

export function indexToOffset(index: number, dimensions: MapDimensions): OffsetCoord | null {
  const size = mapSize(dimensions)
  safeInteger(index)
  if (index < 0 || index >= size) return null
  return { col: index % dimensions.width, row: Math.floor(index / dimensions.width) }
}

export function axialToIndex(position: AxialCoord, dimensions: MapDimensions): number | null {
  if (!isInsideMap(position, dimensions)) return null
  return rowMajorIndex(axialToOffset(position), dimensions.width)
}

export function indexToAxial(index: number, dimensions: MapDimensions): AxialCoord | null {
  const position = indexToOffset(index, dimensions)
  return position === null ? null : offsetToAxial(position)
}

export function isInsideMap(position: AxialCoord, dimensions: MapDimensions): boolean {
  mapSize(dimensions)
  safeInteger(position.q)
  safeInteger(position.r)
  return containsAxial(position, dimensions)
}

export function getAxialNeighbors({ q, r }: AxialCoord): AxialCoord[] {
  safeInteger(q)
  safeInteger(r)
  return axialDirections.map((direction) => ({
    q: safeInteger(q + direction.q),
    r: safeInteger(r + direction.r),
  }))
}

export function getNeighbors(position: AxialCoord, dimensions: MapDimensions): AxialCoord[] | null {
  if (!isInsideMap(position, dimensions)) return null
  return getAxialNeighbors(position).filter((neighbor) => containsAxial(neighbor, dimensions))
}

export function hexDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = safeInteger(a.q) - safeInteger(b.q)
  const dr = safeInteger(a.r) - safeInteger(b.r)
  return safeInteger(Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)))
}
