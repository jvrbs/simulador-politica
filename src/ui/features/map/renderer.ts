import type { Camera, drawingBuffer } from './camera.ts'
import type { Point } from './hexLayout.ts'
import type { PoliticalMap } from './politicalMap.ts'

type Context = globalThis.CanvasRenderingContext2D

const edgeStyles = {
  grid: { color: 'rgba(16, 23, 30, 0.36)', width: 0.65 },
  outline: { color: '#486175', width: 0.9 },
  coast: { color: '#142737', width: 1 },
  border: { color: '#10171E', width: 1.65 },
} as const

const edgeOrder = ['grid', 'outline', 'coast', 'border'] as const

function traceCell(context: Context, corners: readonly Point[]) {
  context.beginPath()
  context.moveTo(corners[0].x, corners[0].y)
  for (let index = 1; index < corners.length; index += 1) context.lineTo(corners[index].x, corners[index].y)
  context.closePath()
}

export function drawPoliticalMap(
  context: Context, map: PoliticalMap, camera: Camera,
  buffer: ReturnType<typeof drawingBuffer>, highlighted: number | null,
) {
  const { width, height, scaleX, scaleY } = buffer
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, width, height)
  const { x, y, zoom } = camera
  context.setTransform(scaleX * zoom, 0, 0, scaleY * zoom, scaleX * x, scaleY * y)

  for (const { corners, fill } of map.cells) {
    traceCell(context, corners)
    context.fillStyle = fill
    context.fill()
  }

  context.lineCap = 'round'
  for (const kind of edgeOrder) {
    const style = edgeStyles[kind]
    context.beginPath()
    for (const { start, end } of map.edges[kind]) {
      context.moveTo(start.x, start.y)
      context.lineTo(end.x, end.y)
    }
    context.strokeStyle = style.color
    context.lineWidth = style.width / zoom
    context.stroke()
  }

  const selected = highlighted === null ? undefined : map.cells[highlighted]
  if (selected) {
    traceCell(context, selected.corners)
    context.fillStyle = 'rgba(255, 237, 184, 0.24)'
    context.fill()
    context.strokeStyle = '#151A20'
    context.lineWidth = 3.5 / zoom
    context.stroke()
    context.strokeStyle = '#FFF1C9'
    context.lineWidth = 1.7 / zoom
    context.stroke()
  }

  for (const capital of map.capitals) {
    context.beginPath()
    context.arc(capital.x, capital.y, 4.1 / zoom, 0, 2 * Math.PI)
    context.fillStyle = '#10171E'
    context.fill()
    context.strokeStyle = '#EEE8DC'
    context.lineWidth = 1.15 / zoom
    context.stroke()
    context.beginPath()
    context.arc(capital.x, capital.y, 1.65 / zoom, 0, 2 * Math.PI)
    context.fillStyle = '#F0CF93'
    context.fill()
  }
}
