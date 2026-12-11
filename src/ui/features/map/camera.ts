import { tileRadius } from './hexLayout.ts'
import type { Bounds, Point } from './hexLayout.ts'

export interface Viewport {
  readonly width: number
  readonly height: number
}

export interface Camera extends Point {
  readonly zoom: number
}

export const cameraSettings = {
  fitPadding: 20,
  visibleMargin: 72,
  panInset: 1.5 * tileRadius,
  maxZoom: 6,
  zoomStep: 1.25,
  wheelSensitivity: 0.002,
  wheelLineHeight: 16,
  dragThreshold: 5,
  keyboardStep: 42,
} as const

export function worldToScreen(point: Point, camera: Camera): Point {
  return { x: point.x * camera.zoom + camera.x, y: point.y * camera.zoom + camera.y }
}

export function screenToWorld(point: Point, camera: Camera): Point {
  return { x: (point.x - camera.x) / camera.zoom, y: (point.y - camera.y) / camera.zoom }
}

export function hasViewportSize({ width, height }: Viewport): boolean {
  return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
}

export function fitCamera(bounds: Bounds, viewport: Viewport): Camera {
  const { width, height } = viewport
  const padding = Math.min(cameraSettings.fitPadding, width / 8, height / 8)
  const zoom = Math.min(
    (width - 2 * padding) / (bounds.maxX - bounds.minX),
    (height - 2 * padding) / (bounds.maxY - bounds.minY),
  )
  return {
    x: (width - (bounds.minX + bounds.maxX) * zoom) / 2,
    y: (height - (bounds.minY + bounds.maxY) * zoom) / 2,
    zoom,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function constrainAxis(offset: number, viewport: number, min: number, max: number, inset: number): number {
  const halfSpan = (max - min) / 2
  const visible = Math.min(cameraSettings.visibleMargin, viewport / 3, halfSpan)
  // Exclui as pontas vazias do retângulo que contém os hexágonos.
  const margin = visible + Math.min(inset, halfSpan)
  return clamp(offset, margin - max, viewport - margin - min)
}

function constrain(camera: Camera, bounds: Bounds, viewport: Viewport): Camera {
  const { zoom } = camera
  const inset = cameraSettings.panInset * zoom
  return {
    x: constrainAxis(camera.x, viewport.width, bounds.minX * zoom, bounds.maxX * zoom, inset),
    y: constrainAxis(camera.y, viewport.height, bounds.minY * zoom, bounds.maxY * zoom, inset),
    zoom,
  }
}

export function resizeCamera(camera: Camera, previous: Viewport, next: Viewport, bounds: Bounds): Camera {
  if (!hasViewportSize(previous) || !hasViewportSize(next)
    || (previous.width === next.width && previous.height === next.height)) return camera

  const oldFit = fitCamera(bounds, previous)
  const newFit = fitCamera(bounds, next)
  if (camera.x === oldFit.x && camera.y === oldFit.y && camera.zoom === oldFit.zoom) return newFit

  const center = screenToWorld({ x: previous.width / 2, y: previous.height / 2 }, camera)
  const relativeZoom = clamp(camera.zoom / oldFit.zoom, 1, cameraSettings.maxZoom)
  const zoom = newFit.zoom * relativeZoom
  return constrain({ x: next.width / 2 - center.x * zoom, y: next.height / 2 - center.y * zoom, zoom }, bounds, next)
}

export function panCamera(camera: Camera, delta: Point, bounds: Bounds, viewport: Viewport): Camera {
  return constrain({ x: camera.x + delta.x, y: camera.y + delta.y, zoom: camera.zoom }, bounds, viewport)
}

export function zoomCamera(camera: Camera, factor: number, anchor: Point, bounds: Bounds, viewport: Viewport): Camera {
  const minimum = fitCamera(bounds, viewport).zoom
  const zoom = clamp(camera.zoom * factor, minimum, minimum * cameraSettings.maxZoom)
  if (zoom === camera.zoom) return camera
  const fixed = screenToWorld(anchor, camera)
  return constrain({ x: anchor.x - fixed.x * zoom, y: anchor.y - fixed.y * zoom, zoom }, bounds, viewport)
}

export function crossedDragThreshold(origin: Point, position: Point): boolean {
  return Math.hypot(position.x - origin.x, position.y - origin.y) >= cameraSettings.dragThreshold
}

export function drawingBuffer({ width, height }: Viewport, density: number) {
  const bufferWidth = Math.max(1, Math.round(width * density))
  const bufferHeight = Math.max(1, Math.round(height * density))
  return { width: bufferWidth, height: bufferHeight, scaleX: bufferWidth / width, scaleY: bufferHeight / height }
}
