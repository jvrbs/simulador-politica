import { assert, expect, it } from 'vitest'
import { initialTileCount, initialWorldConfig } from '../../src/engine/config/world.ts'
import {
  axialToIndex, axialToOffset, getAxialNeighbors, getNeighbors, hexDistance,
  indexToAxial, indexToOffset, isInsideMap, offsetToAxial, offsetToIndex,
} from '../../src/engine/world/hexGeometry.ts'
import type { MapDimensions, OffsetCoord } from '../../src/engine/world/hexGeometry.ts'

const standardMap = initialWorldConfig
const { width, height } = standardMap
const origin = { q: 0, r: 0 }

// Oráculo em offset. A paridade determina a coluna diagonal em ambas as linhas adjacentes.
function referenceNeighbors({ col, row }: OffsetCoord, map: MapDimensions): OffsetCoord[] {
  const diagonal = row % 2 === 0 ? col - 1 : col + 1
  return [
    { col: col - 1, row }, { col: col + 1, row },
    { col, row: row - 1 }, { col: diagonal, row: row - 1 },
    { col, row: row + 1 }, { col: diagonal, row: row + 1 },
  ].filter(({ col, row }) => col >= 0 && col < map.width && row >= 0 && row < map.height)
}

function coordinateKey({ col, row }: OffsetCoord): string {
  return `${col},${row}`
}

function referenceDistances(start: OffsetCoord, map: MapDimensions): Map<string, number> {
  const queue = [{ position: start, distance: 0 }]
  const distances = new Map([[coordinateKey(start), 0]])

  for (const { position, distance } of queue) {
    for (const neighbor of referenceNeighbors(position, map)) {
      const key = coordinateKey(neighbor)
      if (distances.has(key)) continue
      distances.set(key, distance + 1)
      queue.push({ position: neighbor, distance: distance + 1 })
    }
  }
  return distances
}

it.each([
  { col: 3, row: 0, q: 3 },
  { col: 3, row: 1, q: 3 },
  { col: 3, row: 2, q: 2 },
  { col: 3, row: 3, q: 2 },
  { col: 0, row: 3, q: -1 },
  { col: 0, row: -3, q: 2 },
  { col: -4, row: -2, q: -3 },
])('converte offset ($col, $row) de e para axial', ({ col, row, q }) => {
  expect(offsetToAxial({ col, row })).toEqual({ q, r: row })
  expect(axialToOffset({ q, r: row })).toEqual({ col, row })
})

it('converte o primeiro e o último índice do mapa padrão', () => {
  expect(indexToOffset(0, standardMap)).toEqual({ col: 0, row: 0 })
  expect(indexToAxial(0, standardMap)).toEqual(origin)
  expect(offsetToIndex({ col: 0, row: 0 }, standardMap)).toBe(0)
  expect(axialToIndex(origin, standardMap)).toBe(0)

  const last = initialTileCount - 1
  expect(last).toBe(767)
  expect(indexToOffset(last, standardMap)).toEqual({ col: width - 1, row: height - 1 })
  expect(indexToAxial(last, standardMap)).toEqual({ q: 20, r: 23 })
  expect(axialToIndex({ q: 20, r: 23 }, standardMap)).toBe(last)
})

it('converte os 768 hexágonos em ambos os sentidos com índices únicos em ordem de linha', () => {
  const indices = new Set<number>()

  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      const offset = { col, row }
      const index = offsetToIndex(offset, standardMap)
      assert(index !== null)

      const axial = offsetToAxial(offset)
      expect(isInsideMap(axial, standardMap)).toBe(true)
      expect(index).toBe(row * width + col)
      expect(axialToIndex(axial, standardMap)).toBe(index)
      expect(indexToAxial(index, standardMap)).toEqual(axial)
      expect(indexToOffset(index, standardMap)).toEqual(offset)
      expect(axialToOffset(axial)).toEqual(offset)
      indices.add(index)
    }
  }
  expect(indices.size).toBe(initialTileCount)
})

it('mantém seis direções horárias a partir de leste e a mesma ordem após recortar o mapa', () => {
  const directions = [
    { q: 1, r: 0 }, { q: 0, r: 1 }, { q: -1, r: 1 },
    { q: -1, r: 0 }, { q: 0, r: -1 }, { q: 1, r: -1 },
  ]
  expect(getAxialNeighbors(origin)).toEqual(directions)
  expect(getNeighbors(origin, standardMap)).toEqual([directions[0], directions[1]])

  const edge = { q: 0, r: 1 }
  expect(getNeighbors(edge, standardMap)).toEqual([
    { q: 1, r: 1 }, { q: 0, r: 2 }, { q: -1, r: 2 }, { q: 0, r: 0 }, { q: 1, r: 0 },
  ])
})

it('confere cada vizinhança finita, incluindo bordas, cantos e reciprocidade', () => {
  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      const offset = { col, row }
      const axial = offsetToAxial(offset)
      const actual = getNeighbors(axial, standardMap)
      const expected = referenceNeighbors(offset, standardMap)
      assert(actual !== null)

      expect(actual).toHaveLength(expected.length)
      const keys = actual.map((neighbor) => coordinateKey(axialToOffset(neighbor)))
      expect(new Set(keys).size).toBe(actual.length)
      expect(new Set(keys)).toEqual(new Set(expected.map(coordinateKey)))
      for (const neighbor of actual) {
        expect(isInsideMap(neighbor, standardMap)).toBe(true)
        expect(getNeighbors(neighbor, standardMap)).toContainEqual(axial)
        expect(hexDistance(axial, neighbor)).toBe(1)
      }
      expect(hexDistance(axial, axial)).toBe(0)
    }
  }
})

it.each([
  { width: 1, height: 1, counts: [0] },
  { width: 1, height: 5, counts: [1, 2, 2, 2, 1] },
  { width: 5, height: 1, counts: [1, 2, 2, 2, 1] },
  { width: 3, height: 5, counts: [2, 4, 3, 5, 6, 3, 3, 6, 5, 5, 6, 3, 2, 4, 3] },
])('respeita os limites no mapa $width × $height', ({ width, height, counts }) => {
  const map = { width, height }
  for (const [index, count] of counts.entries()) {
    const axial = indexToAxial(index, map)
    assert(axial !== null)
    expect(axialToIndex(axial, map)).toBe(index)
    expect(getNeighbors(axial, map)).toHaveLength(count)
  }
})

it.each([
  { a: { q: 0, r: 0 }, b: { q: 3, r: 2 }, distance: 5 },
  { a: { q: 0, r: 0 }, b: { q: -3, r: 2 }, distance: 3 },
  { a: { q: -2, r: -1 }, b: { q: 1, r: 3 }, distance: 7 },
])('mede $distance passos nos casos de referência axiais', ({ a, b, distance }) => {
  expect(hexDistance(a, b)).toBe(distance)
  expect(hexDistance(b, a)).toBe(distance)
})

it('compara a distância axial com busca em largura independente para quatro origens e todo o mapa', () => {
  const sources = [
    { col: 0, row: 0 }, { col: width - 1, row: height - 1 },
    { col: width - 1, row: 0 }, { col: Math.floor(width / 2), row: Math.floor(height / 2) },
  ]
  for (const start of sources) {
    const distances = referenceDistances(start, standardMap)
    const a = offsetToAxial(start)
    expect(distances.size).toBe(initialTileCount)

    for (let row = 0; row < height; row += 1) {
      for (let col = 0; col < width; col += 1) {
        const b = offsetToAxial({ col, row })
        const expected = distances.get(coordinateKey({ col, row }))
        expect(hexDistance(a, b)).toBe(expected)
        expect(hexDistance(b, a)).toBe(expected)
      }
    }
  }
})

it('respeita a desigualdade triangular com cada hexágono como ponto intermediário', () => {
  const a = origin
  const c = offsetToAxial({ col: width - 1, row: height - 1 })
  for (let index = 0; index < initialTileCount; index += 1) {
    const b = indexToAxial(index, standardMap)
    assert(b !== null)
    const ab = hexDistance(a, b)
    const bc = hexDistance(b, c)
    const ac = hexDistance(a, c)
    expect(ac).toBeLessThanOrEqual(ab + bc)
    expect(ab).toBeLessThanOrEqual(ac + bc)
    expect(bc).toBeLessThanOrEqual(ab + ac)
  }
})

it('distingue posições válidas fora do mapa de entradas numericamente inválidas', () => {
  const validNegativeQ = { q: -1, r: 3 }
  expect(isInsideMap(validNegativeQ, standardMap)).toBe(true)
  expect(axialToIndex(validNegativeQ, standardMap)).toBe(3 * width)

  for (const outside of [
    { q: -1, r: 0 }, { q: width, r: 0 }, { q: 0, r: -1 },
    { q: 0, r: height }, { q: Number.MAX_SAFE_INTEGER, r: 2 },
  ]) {
    expect(isInsideMap(outside, standardMap)).toBe(false)
    expect(axialToIndex(outside, standardMap)).toBeNull()
    expect(getNeighbors(outside, standardMap)).toBeNull()
  }
  expect(offsetToIndex({ col: -1, row: 1 }, standardMap)).toBeNull()
  expect(offsetToIndex({ col: 0, row: height }, standardMap)).toBeNull()
  for (const index of [-1, initialTileCount, Number.MAX_SAFE_INTEGER]) {
    expect(indexToOffset(index, standardMap)).toBeNull()
    expect(indexToAxial(index, standardMap)).toBeNull()
  }
})

it('rejeita frações, não finitos e números fora dos inteiros seguros', () => {
  for (const value of [0.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    const axial = { q: 0, r: value }
    const offset = { col: value, row: 0 }
    expect(() => axialToOffset(axial)).toThrow(RangeError)
    expect(() => offsetToAxial(offset)).toThrow(RangeError)
    expect(() => axialToIndex(axial, standardMap)).toThrow(RangeError)
    expect(() => offsetToIndex(offset, standardMap)).toThrow(RangeError)
    expect(() => indexToOffset(value, standardMap)).toThrow(RangeError)
    expect(() => indexToAxial(value, standardMap)).toThrow(RangeError)
    expect(() => isInsideMap(axial, standardMap)).toThrow(RangeError)
    expect(() => getNeighbors(axial, standardMap)).toThrow(RangeError)
    expect(() => getAxialNeighbors(axial)).toThrow(RangeError)
    expect(() => hexDistance(origin, axial)).toThrow(RangeError)
  }
})

it('rejeita dimensões inválidas mesmo quando a posição está fora do mapa', () => {
  for (const map of [
    { width: 0, height: 1 }, { width: 1, height: -1 }, { width: 1.5, height: 1 },
    { width: 1, height: NaN }, { width: Infinity, height: 1 },
    { width: Number.MAX_SAFE_INTEGER + 1, height: 1 }, { width: 65536, height: 65536 },
  ]) {
    const outside = { q: -1, r: -1 }
    expect(() => isInsideMap(outside, map)).toThrow(RangeError)
    expect(() => getNeighbors(outside, map)).toThrow(RangeError)
    expect(() => axialToIndex(outside, map)).toThrow(RangeError)
    expect(() => offsetToIndex({ col: -1, row: -1 }, map)).toThrow(RangeError)
    expect(() => indexToOffset(-1, map)).toThrow(RangeError)
    expect(() => indexToAxial(-1, map)).toThrow(RangeError)
  }
})

it('mantém a precisão até o maior índice de array e rejeita resultados não seguros', () => {
  const height = 2 ** 32 - 1
  const tallMap = { width: 1, height }
  const last = height - 1
  expect(indexToOffset(last, tallMap)).toEqual({ col: 0, row: last })
  expect(indexToAxial(last, tallMap)).toEqual({ q: -2147483647, r: last })
  expect(axialToIndex({ q: -2147483647, r: last }, tallMap)).toBe(last)
  expect(indexToOffset(last + 1, tallMap)).toBeNull()

  const max = Number.MAX_SAFE_INTEGER
  expect(hexDistance(origin, { q: max, r: 0 })).toBe(max)
  expect(() => hexDistance(origin, { q: max, r: 1 })).toThrow(RangeError)
  expect(() => hexDistance({ q: -max, r: 0 }, { q: max, r: 0 })).toThrow(RangeError)
  expect(() => getAxialNeighbors({ q: max, r: 0 })).toThrow(RangeError)
  expect(() => axialToOffset({ q: max, r: 2 })).toThrow(RangeError)
  expect(() => offsetToAxial({ col: max, row: -1 })).toThrow(RangeError)
})

it('aceita objetos congelados e devolve vizinhos sem compartilhar a lista interna', () => {
  const axial = Object.freeze({ q: 0, r: 1 })
  const map = Object.freeze({ width: 3, height: 3 })
  expect(axialToIndex(axial, map)).toBe(3)

  const first = getNeighbors(axial, map)
  assert(first !== null)
  first.pop()
  expect(getNeighbors(axial, map)).toHaveLength(5)
})
