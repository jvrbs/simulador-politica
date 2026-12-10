import { assert, describe, expect, it } from 'vitest'
import { createGame } from '../../src/engine/core/game.ts'
import {
  crossedDragThreshold, drawingBuffer, fitCamera, panCamera, screenToWorld, worldToScreen, zoomCamera,
} from '../../src/ui/features/map/camera.ts'
import {
  axialToPoint, hexCorners, hexIndexAtPoint, mapBounds, pointToAxial, roundAxial,
} from '../../src/ui/features/map/hexLayout.ts'
import type { MapWorld, Point } from '../../src/ui/features/map/hexLayout.ts'
import { projectPoliticalMap } from '../../src/ui/features/map/politicalMap.ts'

const root3 = Math.sqrt(3)
const tinyWorld: MapWorld = {
  width: 2, height: 2,
  tiles: [
    { id: 'hex:0', q: 0, r: 0, terrain: 'forest', countryId: 'country:1', provinceId: null },
    { id: 'hex:1', q: 1, r: 0, terrain: 'field', countryId: 'country:2', provinceId: null },
    { id: 'hex:2', q: 0, r: 1, terrain: 'sea', countryId: null, provinceId: null },
    { id: 'hex:3', q: 1, r: 1, terrain: 'desert', countryId: 'country:2', provinceId: null },
  ],
  countries: {
    'country:1': { id: 'country:1', color: '#AABBCC', name: 'Um', capitalHexId: 'hex:0' },
    'country:2': { id: 'country:2', color: '#CA9000', name: 'Dois', capitalHexId: 'hex:3' },
  },
  provinces: {},
}

function gameFor(seed: string) {
  const created = createGame(seed)
  assert(created.ok)
  return created.engine
}

function expectPoint(actual: Point, expected: Point) {
  expect(actual.x).toBeCloseTo(expected.x, 10)
  expect(actual.y).toBeCloseTo(expected.y, 10)
}

describe('geometria gráfica', () => {
  it('projeta os centros pointy-top com raio configurável', () => {
    expectPoint(axialToPoint({ q: 1, r: 0 }, 2), { x: 2 * root3, y: 0 })
    expectPoint(axialToPoint({ q: 0, r: 1 }, 2), { x: root3, y: 3 })
    const corners = hexCorners({ x: 0, y: 0 }, 2)
    expectPoint(corners[0], { x: root3, y: -1 })
    expectPoint(corners[1], { x: root3, y: 1 })
    expectPoint(corners[5], { x: 0, y: -2 })
  })

  it('inverte a posição gráfica sem arredondar os eixos isoladamente', () => {
    const axial = pointToAxial({ x: 1.1 * root3, y: 0.9 }, 1)
    expect(axial.q).toBeCloseTo(0.8)
    expect(axial.r).toBeCloseTo(0.6)
    expect(roundAxial(axial)).toEqual({ q: 1, r: 0 })
    expect(roundAxial({ q: 0.2, r: 0.53 })).toEqual({ q: 0, r: 1 })
  })

  it('aplica o desempate de cube rounding em arestas e vértices', () => {
    expect(roundAxial({ q: 0.5, r: 0 })).toEqual({ q: 1, r: 0 })
    expect(roundAxial({ q: -0.5, r: 0 })).toEqual({ q: 0, r: 0 })
    expect(roundAxial({ q: 0.5, r: 0.5 })).toEqual({ q: 1, r: 0 })
    expect(roundAxial({ q: 1 / 3, r: 1 / 3 })).toEqual({ q: 0, r: 0 })
  })

  it('identifica os centros dos 768 hexágonos reais pela ordem odd-r independente', () => {
    const { world } = gameFor('0').getSnapshot()
    expect(world.tiles).toHaveLength(768)
    for (let row = 0; row < 24; row += 1) {
      for (let col = 0; col < 32; col += 1) {
        const center = { x: (col + (row % 2) / 2) * root3, y: 1.5 * row }
        expect(hexIndexAtPoint(center, world)).toBe(row * 32 + col)
      }
    }
    expect(axialToPoint({ q: -11, r: 22 })).toEqual({ x: 0, y: 33 })
    expect(hexIndexAtPoint({ x: 0, y: 33 }, world)).toBe(704)
  })

  it('separa pontos vizinhos em ambos os lados de uma aresta', () => {
    expect(hexIndexAtPoint({ x: root3 / 2 - 1e-7, y: 0.15 }, tinyWorld)).toBe(0)
    expect(hexIndexAtPoint({ x: root3 / 2 + 1e-7, y: 0.15 }, tinyWorld)).toBe(1)
    expect(hexIndexAtPoint({ x: -root3 / 2 + 1e-7, y: 0.15 }, tinyWorld)).toBe(0)
    expect(hexIndexAtPoint({ x: -root3 / 2 - 1e-7, y: 0.15 }, tinyWorld)).toBeNull()
  })

  it('separa terra, mar e pontos fora da silhueta nos cantos da grade', () => {
    expect(tinyWorld.tiles[hexIndexAtPoint({ x: 0, y: 0 }, tinyWorld) ?? -1]?.terrain).toBe('forest')
    expect(hexIndexAtPoint({ x: root3 / 2, y: 1.5 }, tinyWorld)).toBe(2)
    expect(hexIndexAtPoint({ x: 1.5 * root3, y: 2.5 - 1e-7 }, tinyWorld)).toBe(3)
    expect(hexIndexAtPoint({ x: 1.5 * root3, y: 2.5 + 1e-7 }, tinyWorld)).toBeNull()
    expect(hexIndexAtPoint({ x: root3 / 2 - 0.01, y: -0.99 }, tinyWorld)).toBeNull()
    expect(hexIndexAtPoint({ x: -0.7, y: 2.2 }, tinyWorld)).toBeNull()
    expect(hexIndexAtPoint({ x: Number.POSITIVE_INFINITY, y: 0 }, tinyWorld)).toBeNull()
  })

  it('inclui as pontas e o deslocamento odd-r em dimensões alternativas', () => {
    expect(mapBounds({ width: 1, height: 1 }, 2)).toEqual({ minX: -root3, maxX: root3, minY: -2, maxY: 2 })
    const bounds = mapBounds({ width: 48, height: 12 })
    expect(bounds.minX).toBeCloseTo(-root3 / 2)
    expect(bounds.maxX).toBeCloseTo(48 * root3)
    expect(bounds.maxY).toBe(17.5)
    expect(hexIndexAtPoint({ x: 47.5 * root3, y: 16.5 }, { width: 48, height: 12 })).toBe(575)
  })
})

describe('câmera e interação', () => {
  const dimensions = { width: 32, height: 24 }
  const bounds = mapBounds(dimensions)
  const viewport = { width: 781, height: 315 }
  const center = { x: viewport.width / 2, y: viewport.height / 2 }

  it('aplica e inverte escala e translação em pixels CSS', () => {
    const camera = { x: 21, y: -10, zoom: 2.5 }
    expect(worldToScreen({ x: -4, y: 3 }, camera)).toEqual({ x: 11, y: -2.5 })
    expect(screenToWorld({ x: 11, y: -2.5 }, camera)).toEqual({ x: -4, y: 3 })
  })

  it.each([0.8, 3, 12])('localiza o mesmo hexágono com zoom %s e translação', (zoom) => {
    const camera = { x: 150 - zoom * 5, y: 180, zoom }
    const centerOfTile = { x: 5.5 * root3, y: 34.5 }
    const screen = worldToScreen(centerOfTile, camera)
    const position = screenToWorld(screen, camera)
    expect(hexIndexAtPoint(position, dimensions)).toBe(23 * 32 + 5)
  })

  it('enquadra todos os vértices, centraliza e permite restaurar a vista inicial', () => {
    const fit = fitCamera(bounds, viewport)
    const topLeft = worldToScreen({ x: bounds.minX, y: bounds.minY }, fit)
    const bottomRight = worldToScreen({ x: bounds.maxX, y: bounds.maxY }, fit)
    expect(topLeft.x).toBeGreaterThanOrEqual(19.99999)
    expect(topLeft.y).toBeGreaterThanOrEqual(19.99999)
    expect(bottomRight.x).toBeLessThanOrEqual(viewport.width - 19.99999)
    expect(bottomRight.y).toBeLessThanOrEqual(viewport.height - 19.99999)
    expectPoint({ x: (topLeft.x + bottomRight.x) / 2, y: (topLeft.y + bottomRight.y) / 2 }, center)
    const moved = panCamera(zoomCamera(fit, 2, center, bounds, viewport), { x: 70, y: -30 }, bounds, viewport)
    expect(moved).not.toEqual(fit)
    expect(fitCamera(bounds, viewport)).toEqual(fit)
  })

  it('mantém o ponto sob o cursor ao mudar o zoom', () => {
    const initial = fitCamera(bounds, viewport)
    const cursor = { x: 305, y: 116 }
    const anchoredWorld = screenToWorld(cursor, initial)
    const zoomed = zoomCamera(initial, 1.65, cursor, bounds, viewport)
    expect(zoomed.zoom).toBeCloseTo(initial.zoom * 1.65)
    expectPoint(worldToScreen(anchoredWorld, zoomed), cursor)
  })

  it('limita o zoom entre o enquadramento e seis vezes sua escala', () => {
    const fit = fitCamera(bounds, viewport)
    expect(zoomCamera(fit, 0.01, center, bounds, viewport)).toBe(fit)
    const max = zoomCamera(fit, 1000, center, bounds, viewport)
    expect(max.zoom).toBeCloseTo(fit.zoom * 6)
    expect(zoomCamera(max, 2, center, bounds, viewport)).toBe(max)
    expect(zoomCamera(max, 0.01, center, bounds, viewport).zoom).toBeCloseTo(fit.zoom)
  })

  it('mantém área do mapa visível mesmo após um deslocamento extremo', () => {
    const camera = zoomCamera(fitCamera(bounds, viewport), 4, center, bounds, viewport)
    const moved = panCamera(camera, { x: 5000, y: -5000 }, bounds, viewport)
    const topLeft = worldToScreen({ x: bounds.minX, y: bounds.minY }, moved)
    const bottomRight = worldToScreen({ x: bounds.maxX, y: bounds.maxY }, moved)
    expect(topLeft.x).toBeCloseTo(viewport.width - 72 - 1.5 * camera.zoom)
    expect(bottomRight.y).toBeCloseTo(72 + 1.5 * camera.zoom)
  })

  it('mantém a silhueta de um mapa ímpar estreito visível em zoom máximo', () => {
    const narrow = { width: 1, height: 2 }
    const narrowBounds = mapBounds(narrow)
    const area = { width: 540, height: 730 }
    const fit = fitCamera(narrowBounds, area)
    const zoomed = zoomCamera(fit, 6, { x: 270, y: 365 }, narrowBounds, area)
    const moved = panCamera(zoomed, { x: -50_000, y: 50_000 }, narrowBounds, area)
    const visiblePoint = screenToWorld({ x: 72, y: area.height - 36 }, moved)
    expect(hexIndexAtPoint(visiblePoint, narrow)).toBe(0)
  })

  it('aplica o limiar de arraste sobre a distância em pixels CSS', () => {
    const origin = { x: 13, y: 18 }
    expect(crossedDragThreshold(origin, { x: 14, y: 20 })).toBe(false)
    expect(crossedDragThreshold(origin, { x: 16, y: 22 })).toBe(true)
    expect(crossedDragThreshold(origin, { x: 13, y: 12 })).toBe(true)
  })

  it('dimensiona o buffer separadamente e preserva o hit test em DPR fracionário', () => {
    const css = { width: 251.5, height: 133.25 }
    const buffer = drawingBuffer(css, 1.5)
    expect(buffer).toMatchObject({ width: 377, height: 200 })
    const camera = fitCamera(mapBounds(tinyWorld), css)
    const screen = worldToScreen({ x: root3 / 2, y: 1.5 }, camera)
    const device = { x: screen.x * buffer.scaleX, y: screen.y * buffer.scaleY }
    const pointer = { x: device.x / buffer.scaleX, y: device.y / buffer.scaleY }
    expect(hexIndexAtPoint(screenToWorld(pointer, camera), tinyWorld)).toBe(2)
  })
})

describe('projeção política', () => {
  it('classifica grade, fronteira nacional, costas e contorno externo', () => {
    const { edges } = projectPoliticalMap(tinyWorld)
    expect(edges.grid).toHaveLength(1)
    expect(edges.border).toHaveLength(1)
    expect(edges.coast).toHaveLength(3)
    expect(edges.outline).toHaveLength(14)
    expectPoint(edges.border[0].start, { x: root3 / 2, y: -0.5 })
    expectPoint(edges.border[0].end, { x: root3 / 2, y: 0.5 })
  })

  it('emite cada aresta geométrica uma única vez inclusive entre linhas odd-r', () => {
    const edges = Object.values(projectPoliticalMap(tinyWorld).edges).flat()
    const pointKey = ({ x, y }: Point) => `${Math.round(x * 1e8)}:${Math.round(y * 1e8)}`
    const keys = edges.map(({ start, end }) => [pointKey(start), pointKey(end)].sort().join('|'))
    expect(keys).toHaveLength(19)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('reutiliza as cores nacionais e posiciona as capitais nos centros fornecidos', () => {
    const map = projectPoliticalMap(tinyWorld)
    expect(map.cells.map(({ fill }) => fill)).toEqual(['#AABBCC', '#CA9000', '#245577', '#CA9000'])
    expect(map.capitals).toHaveLength(2)
    expectPoint(map.capitals[0], { x: 0, y: 0 })
    expectPoint(map.capitals[1], { x: 1.5 * root3, y: 1.5 })
  })

  it.each(['0', '32'])('preserva o snapshot, revisão e PRNG ao desenhar e inspecionar a seed %s', (seed) => {
    const game = gameFor(seed)
    const snapshot = game.getSnapshot()
    const captured = game.exportState()
    const map = projectPoliticalMap(snapshot.world)
    expect(map.capitals).toHaveLength(8)
    const camera = fitCamera(map.bounds, { width: 700, height: 400 })
    const capitalOnScreen = worldToScreen(map.capitals[0], camera)
    const index = hexIndexAtPoint(screenToWorld(capitalOnScreen, camera), snapshot.world)
    assert(index !== null)
    const picked = snapshot.world.tiles[index]
    assert(picked.countryId !== null)
    expect(snapshot.world.countries[picked.countryId]?.capitalHexId).toBe(picked.id)
    expect(game.getSnapshot()).toBe(snapshot)
    expect(game.exportState()).toEqual(captured)
  })
})
