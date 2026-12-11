import { StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { createGame } from '../../src/engine/core/game.ts'
import { WorldScreen } from '../../src/ui/screens/WorldScreen.tsx'

export async function runMapResizeChecks() {
  const created = createGame('0')
  if (!created.ok) throw new Error('Fixture da seed 0 indisponível.')
  const { engine } = created
  const game = engine.getSnapshot()
  const before = JSON.stringify(engine.exportState())
  const checks: string[] = []
  function check(condition: boolean, message: string) {
    if (!condition) throw new Error(message)
    checks.push(message)
  }

  const host = globalThis.document.createElement('div')
  host.style.cssText = 'position:fixed;left:0;top:0;width:1120px;height:900px;overflow:auto;background:#10171e;'
  globalThis.document.body.append(host)
  const root = createRoot(host)
  async function settle() {
    for (let frame = 0; frame < 3; frame += 1) {
      await new Promise<void>((resolve) => globalThis.requestAnimationFrame(() => resolve()))
    }
  }

  try {
    flushSync(() => root.render(<StrictMode><WorldScreen game={game} /></StrictMode>))
    await settle()
    const canvas = host.querySelector('canvas')
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) throw new Error('Canvas ausente.')
    let draws = 0
    const clear = ctx.clearRect.bind(ctx)
    ctx.clearRect = (...args) => { draws += 1; clear(...args) }
    const center = () => {
      const { a, d, e, f } = ctx.getTransform()
      return { x: (canvas.width / 2 - e) / a, y: (canvas.height / 2 - f) / d }
    }
    const near = (a: ReturnType<typeof center>, b: ReturnType<typeof center>) =>
      Math.abs(a.x - b.x) < 1e-5 && Math.abs(a.y - b.y) < 1e-5
    function key() {
      canvas?.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key: 'ArrowRight' }))
    }
    const country = host.querySelector('button[aria-pressed="false"]')
    const zoom = host.querySelector('button[aria-label="Aumentar zoom"]')
    if (!(country instanceof globalThis.HTMLButtonElement) || !(zoom instanceof globalThis.HTMLButtonElement)) {
      throw new Error('Controles ausentes.')
    }
    flushSync(() => { country.click(); zoom.click(); zoom.click(); key() })
    await settle()
    const observed = center()
    check(draws === 1, 'Três entradas e a atualização do React são agrupadas em um desenho.')
    await settle()
    check(draws === 1, 'A interface em repouso não emite desenhos.')
    const inspected = host.querySelector('#country-panel-title')?.textContent

    host.style.width = '880px'
    await settle()
    check(near(center(), observed) && host.querySelector('[aria-label="Zoom 156%"]') !== null, 'Resize real mantém centro geográfico e zoom.')
    check(host.querySelector('#country-panel-title')?.textContent === inspected, 'Resize preserva o país inspecionado.')

    let captured = false
    let releases = 0
    canvas.setPointerCapture = () => { captured = true }
    canvas.hasPointerCapture = () => captured
    canvas.releasePointerCapture = () => { releases += 1; captured = false }
    const bounds = canvas.getBoundingClientRect()
    const pointer = { isPrimary: true, pointerId: 1, button: 0, clientX: bounds.left + 4, clientY: bounds.top + 4 }
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerdown', pointer))
    const visibleDraws = draws
    canvas.style.height = '0px'
    await settle()
    canvas.dispatchEvent(new globalThis.PointerEvent('pointerup', pointer))
    check(releases === 1 && !captured && host.querySelector('#country-panel-title')?.textContent === inspected, 'Ocultar interrompe o gesto em andamento sem interpretar a soltura como clique.')
    check(draws === visibleDraws, 'Uma viewport de altura zero suspende o desenho.')
    canvas.style.removeProperty('height')
    await settle()
    check(near(center(), observed) && draws === visibleDraws + 1, 'Restaurar a viewport reaproveita a câmera e desenha uma vez.')

    check(engine.getSnapshot() === game && JSON.stringify(engine.exportState()) === before, 'Zoom, inspeção, resize e restauração mantêm o estado autoritativo.')
    const last = draws
    key()
    flushSync(() => root.render(null))
    await settle()
    check(draws === last, 'Desmontar cancela um desenho pendente.')
    return { passed: checks.length, checks }
  } finally {
    flushSync(() => root.unmount())
    host.remove()
  }
}
