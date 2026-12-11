import { describe, expect, it } from 'vitest'
import { drawingBuffer, fitCamera, panCamera, resizeCamera, screenToWorld, worldToScreen, zoomCamera } from '../../src/ui/features/map/camera.ts'
import type { Camera, Viewport } from '../../src/ui/features/map/camera.ts'
import { axialToPoint, hexIndexAtPoint, mapBounds } from '../../src/ui/features/map/hexLayout.ts'

const dimensions = { width: 32, height: 24 }
const bounds = mapBounds(dimensions)
const wide = { width: 820, height: 500 }
const small = { width: 500, height: 360 }
const mid = ({ width, height }: Viewport) => ({ x: width / 2, y: height / 2 })

function expectSameCenter(first: Camera, before: Viewport, second: Camera, after: Viewport) {
  const oldCenter = screenToWorld(mid(before), first)
  const newCenter = screenToWorld(mid(after), second)
  expect(newCenter.x).toBeCloseTo(oldCenter.x, 10)
  expect(newCenter.y).toBeCloseTo(oldCenter.y, 10)
}

describe('resize de câmera', () => {
  it.each([1, 2.5, 6])('preserva o centro deslocado e o zoom relativo de %sx', (relative) => {
    const zoomed = zoomCamera(fitCamera(bounds, wide), relative, mid(wide), bounds, wide)
    const first = panCamera(zoomed, { x: 35, y: -24 }, bounds, wide)
    const next = resizeCamera(first, wide, small, bounds)
    expect(next.zoom / fitCamera(bounds, small).zoom).toBeCloseTo(relative, 10)
    expectSameCenter(first, wide, next, small)
  })

  it('mantém centralizado o mapa integralmente enquadrado', () => {
    expect(resizeCamera(fitCamera(bounds, wide), wide, small, bounds)).toEqual(fitCamera(bounds, small))
  })

  it.each([{ width: 0, height: 300 }, { width: 500, height: 0 }, { width: Number.NaN, height: 100 }])(
    'retém a câmera quando a próxima viewport é inválida: %j', (invalid) => {
      const first = zoomCamera(fitCamera(bounds, wide), 3, mid(wide), bounds, wide)
      const held = resizeCamera(first, wide, invalid, bounds)
      expect(held).toBe(first)
      expectSameCenter(held, wide, resizeCamera(held, wide, small, bounds), small)
    },
  )

  it('respeita os limites de movimento ao preservar uma vista extrema', () => {
    const zoomed = zoomCamera(fitCamera(bounds, wide), 4, mid(wide), bounds, wide)
    const first = panCamera(zoomed, { x: 1e5, y: -1e5 }, bounds, wide)
    const next = resizeCamera(first, wide, small, bounds)
    expect(next.zoom / fitCamera(bounds, small).zoom).toBeCloseTo(4)
    expect(next).toEqual(panCamera(next, { x: 0, y: 0 }, bounds, small))
  })

  it('preserva centro e zoom após vários tamanhos CSS consecutivos', () => {
    const first = zoomCamera(fitCamera(bounds, wide), 2, { x: 370, y: 250 }, bounds, wide)
    const mini = { width: 390, height: 340 }
    const next = resizeCamera(first, wide, mini, bounds)
    const restored = resizeCamera(resizeCamera(next, mini, small, bounds), small, wide, bounds)
    expect(restored.zoom).toBeCloseTo(first.zoom, 10)
    expectSameCenter(first, wide, restored, wide)
  })
})

it.each([[1, 401, 337], [1.25, 502, 422], [1.5, 602, 506], [2, 802, 674]])(
  'mantém o hit test após resize em DPR %s', (dpr, width, height) => {
    const view = { width: 401.2, height: 337.2 }
    const camera = resizeCamera(fitCamera(bounds, wide), wide, view, bounds)
    const buffer = drawingBuffer(view, dpr)
    expect(buffer).toMatchObject({ width, height })
    const css = worldToScreen(axialToPoint({ q: 9, r: 12 }), camera)
    const pixel = { x: Math.round(css.x * buffer.scaleX), y: Math.round(css.y * buffer.scaleY) }
    const pointer = { x: pixel.x / buffer.scaleX, y: pixel.y / buffer.scaleY }
    expect(hexIndexAtPoint(screenToWorld(pointer, camera), dimensions)).toBe(399)
  },
)
