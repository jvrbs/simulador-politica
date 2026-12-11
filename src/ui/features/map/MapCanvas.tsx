import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { ComponentRef, Dispatch } from 'react'
import type { CountryId, HexId } from '../../../engine/model/world.ts'
import layout from '../../styles/layout.module.css'
import { cameraSettings, crossedDragThreshold, drawingBuffer, fitCamera, hasViewportSize, panCamera, resizeCamera, screenToWorld, zoomCamera } from './camera.ts'
import type { Camera, Viewport } from './camera.ts'
import { hexIndexAtPoint } from './hexLayout.ts'
import type { MapWorld, Point } from './hexLayout.ts'
import { projectPoliticalMap } from './politicalMap.ts'
import type { PoliticalMap } from './politicalMap.ts'
import { drawPoliticalMap } from './renderer.ts'
import { MapModeSelector } from './MapModeSelector.tsx'
import { mapModes, terrainPalette } from './mapMode.ts'
import type { MapMode } from './mapMode.ts'
import styles from './MapCanvas.module.css'

interface MapCanvasProps {
  world: MapWorld
  mode: MapMode
  inspectedCountryId: CountryId | null
  selectedHexId: HexId | null
  onModeChange: Dispatch<MapMode>
  onInspectHex: Dispatch<HexId | null>
}

interface PointerDrag {
  id: number
  origin: Point
  previous: Point
  dragging: boolean
}

export function MapCanvas({ world, mode, inspectedCountryId, selectedHexId, onModeChange, onInspectHex }: MapCanvasProps) {
  const canvasRef = useRef<ComponentRef<'canvas'>>(null)
  const controls = useRef<{ zoomIn: () => void; zoomOut: () => void; reset: () => void; invalidate: () => void } | null>(null)
  const [zoomLevel, setZoomLevel] = useState(1)
  const [available, setAvailable] = useState(true)
  const selectedIndex = selectedHexId === null ? -1 : world.tiles.findIndex((tile) => tile.id === selectedHexId)

  const drawVisuals = useEffectEvent((context: globalThis.CanvasRenderingContext2D, map: PoliticalMap, camera: Camera, buffer: ReturnType<typeof drawingBuffer>) => {
    drawPoliticalMap(context, map, camera, buffer, selectedIndex < 0 ? null : selectedIndex, mode, inspectedCountryId)
  })
  const inspectHex = useEffectEvent((index: number | null) => onInspectHex(index === null ? null : world.tiles[index].id))

  useEffect(() => {
    controls.current?.invalidate()
  }, [mode, inspectedCountryId, selectedHexId])

  useEffect(() => {
    const element = canvasRef.current
    if (!element) return
    const canvas = element
    const renderingContext = canvas.getContext('2d')
    if (!renderingContext) {
      const frame = globalThis.requestAnimationFrame(() => setAvailable(false))
      return () => globalThis.cancelAnimationFrame(frame)
    }
    const context = renderingContext

    const map = projectPoliticalMap(world)
    let viewport: Viewport | null = null
    let camera: Camera | null = null
    let buffer: ReturnType<typeof drawingBuffer> | null = null
    let pointer: PointerDrag | null = null
    let frame: number | null = null

    function invalidate() {
      if (!buffer || frame !== null) return
      frame = globalThis.requestAnimationFrame(() => {
        frame = null
        updateSize()
        if (!viewport || !camera || !buffer) return
        if (canvas.width !== buffer.width) canvas.width = buffer.width
        if (canvas.height !== buffer.height) canvas.height = buffer.height
        drawVisuals(context, map, camera, buffer)
        setZoomLevel(camera.zoom / fitCamera(map.bounds, viewport).zoom)
      })
    }

    function cancelFrame() {
      if (frame === null) return
      globalThis.cancelAnimationFrame(frame)
      frame = null
    }

    function endDrag() {
      const id = pointer?.id
      pointer = null
      canvas.removeAttribute('data-dragging')
      if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    }

    function updateSize() {
      const { width, height } = canvas.getBoundingClientRect()
      const next = { width, height }
      if (!hasViewportSize(next)) {
        buffer = null
        endDrag()
        cancelFrame()
        return false
      }
      const physical = drawingBuffer(next, globalThis.devicePixelRatio)
      if (!viewport || width !== viewport.width || height !== viewport.height) {
        endDrag()
        camera = camera && viewport ? resizeCamera(camera, viewport, next, map.bounds) : fitCamera(map.bounds, next)
        viewport = next
      } else if (buffer?.width === physical.width && buffer.height === physical.height) return false
      buffer = physical
      return true
    }

    function measure() {
      if (updateSize()) invalidate()
    }

    function localPoint(event: { clientX: number; clientY: number }): Point {
      const rect = canvas.getBoundingClientRect()
      return { x: event.clientX - rect.left, y: event.clientY - rect.top }
    }

    function zoom(factor: number, anchor?: Point) {
      if (!viewport || !camera || !buffer) return
      const pivot = anchor ?? { x: viewport.width / 2, y: viewport.height / 2 }
      const next = zoomCamera(camera, factor, pivot, map.bounds, viewport)
      if (next === camera) return
      camera = next
      invalidate()
    }

    function pan(delta: Point) {
      if (!viewport || !camera || !buffer) return
      const next = panCamera(camera, delta, map.bounds, viewport)
      if (next.x === camera.x && next.y === camera.y) return
      camera = next
      invalidate()
    }

    function reset() {
      if (!viewport || !buffer) return
      camera = fitCamera(map.bounds, viewport)
      invalidate()
    }

    function wheel(event: globalThis.WheelEvent) {
      if (!buffer || !viewport || !camera || event.deltaY === 0 || event.ctrlKey) return
      event.preventDefault()
      const unit = event.deltaMode === 1 ? cameraSettings.wheelLineHeight : event.deltaMode === 2 ? viewport.height : 1
      zoom(Math.exp(-event.deltaY * unit * cameraSettings.wheelSensitivity), localPoint(event))
    }

    function pointerDown(event: globalThis.PointerEvent) {
      measure()
      if (!buffer || pointer || !event.isPrimary || event.button !== 0) return
      const origin = localPoint(event)
      pointer = { id: event.pointerId, origin, previous: origin, dragging: false }
      canvas.setPointerCapture(event.pointerId)
    }

    function pointerMove(event: globalThis.PointerEvent) {
      if (!pointer || pointer.id !== event.pointerId) return
      const position = localPoint(event)
      if (!pointer.dragging) {
        if (!crossedDragThreshold(pointer.origin, position)) return
        pointer.dragging = true
        canvas.setAttribute('data-dragging', '')
      }
      pan({ x: position.x - pointer.previous.x, y: position.y - pointer.previous.y })
      pointer.previous = position
    }

    function cancelPointer(event: globalThis.PointerEvent) {
      if (pointer?.id === event.pointerId) endDrag()
    }

    function pointerUp(event: globalThis.PointerEvent) {
      measure()
      if (!pointer || pointer.id !== event.pointerId) return
      pointerMove(event)
      if (!pointer.dragging && viewport && camera) {
        const point = localPoint(event)
        const inside = point.x >= 0 && point.y >= 0 && point.x < viewport.width && point.y < viewport.height
        inspectHex(inside ? hexIndexAtPoint(screenToWorld(point, camera), world) : null)
      }
      cancelPointer(event)
    }

    function keyDown(event: globalThis.KeyboardEvent) {
      const step = cameraSettings.keyboardStep
      switch (event.key) {
        case 'ArrowLeft':
          pan({ x: step, y: 0 })
          break
        case 'ArrowRight':
          pan({ x: -step, y: 0 })
          break
        case 'ArrowUp':
          pan({ x: 0, y: step })
          break
        case 'ArrowDown':
          pan({ x: 0, y: -step })
          break
        default:
          return
      }
      event.preventDefault()
    }

    const observer = new globalThis.ResizeObserver(measure)
    observer.observe(canvas)
    let resolution = globalThis.matchMedia(`(resolution: ${globalThis.devicePixelRatio}dppx)`)
    function watchResolution() {
      resolution.removeEventListener('change', watchResolution)
      resolution = globalThis.matchMedia(`(resolution: ${globalThis.devicePixelRatio}dppx)`)
      resolution.addEventListener('change', watchResolution)
      measure()
    }
    resolution.addEventListener('change', watchResolution)
    canvas.addEventListener('wheel', wheel, { passive: false })
    canvas.addEventListener('pointerdown', pointerDown)
    canvas.addEventListener('pointermove', pointerMove)
    canvas.addEventListener('pointerup', pointerUp)
    canvas.addEventListener('pointercancel', cancelPointer)
    canvas.addEventListener('lostpointercapture', cancelPointer)
    canvas.addEventListener('keydown', keyDown)
    controls.current = {
      zoomIn: () => zoom(cameraSettings.zoomStep),
      zoomOut: () => zoom(1 / cameraSettings.zoomStep),
      reset,
      invalidate,
    }
    measure()

    return () => {
      controls.current = null
      observer.disconnect()
      resolution.removeEventListener('change', watchResolution)
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('pointerdown', pointerDown)
      canvas.removeEventListener('pointermove', pointerMove)
      canvas.removeEventListener('pointerup', pointerUp)
      canvas.removeEventListener('pointercancel', cancelPointer)
      canvas.removeEventListener('lostpointercapture', cancelPointer)
      canvas.removeEventListener('keydown', keyDown)
      endDrag()
      cancelFrame()
    }
  }, [world])

  const tile = world.tiles[selectedIndex]
  const zoomPercent = Math.round(100 * zoomLevel)

  return (
    <section className={styles.panel} aria-labelledby="map-title">
      <header className={styles.toolbar}>
        <h2 id="map-title">Mapa · {mapModes[mode]}</h2>
        <div className={styles.controls}>
          <button
            className={`${layout.secondary} ${styles.zoomButton}`}
            type="button"
            aria-label="Reduzir zoom"
            onClick={() => controls.current?.zoomOut()}
            disabled={!available || zoomLevel <= 1}
          >−</button>
          <span className={styles.zoomValue} aria-label={`Zoom ${zoomPercent}%`}>{zoomPercent}%</span>
          <button
            className={`${layout.secondary} ${styles.zoomButton}`}
            type="button"
            aria-label="Aumentar zoom"
            onClick={() => controls.current?.zoomIn()}
            disabled={!available || zoomLevel >= cameraSettings.maxZoom - 1e-10}
          >+</button>
          <button
            className={layout.secondary}
            type="button"
            disabled={!available}
            onClick={() => controls.current?.reset()}
          >Enquadrar</button>
        </div>
      </header>
      <MapModeSelector mode={mode} onChange={onModeChange} />
      {!available && <p className={styles.message} role="alert">O contexto Canvas 2D está indisponível neste navegador.</p>}
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        hidden={!available}
        tabIndex={0}
        aria-label={`Mapa do mundo · ${mapModes[mode]}`}
        aria-describedby="map-help"
      >
        O mapa requer suporte a Canvas 2D.
      </canvas>
      <footer className={styles.footer}>
        <p id="map-help" className={styles.hint}><span aria-hidden="true" className={styles.capital} /> Capital · Arraste ou use as setas</p>
        <p className={styles.inspection} role="status">
          {tile ? `${terrainPalette[tile.terrain].label} · q ${tile.q}, r ${tile.r}` : 'Clique em um hexágono · A lista também permite inspecionar países'}
        </p>
      </footer>
    </section>
  )
}
