import { StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { createGame } from '../../src/engine/core/game.ts'
import type { GameSnapshot } from '../../src/engine/model/game.ts'
import type { HexTile } from '../../src/engine/model/world.ts'
import { axialToPoint } from '../../src/ui/features/map/hexLayout.ts'
import { WorldScreen } from '../../src/ui/screens/WorldScreen.tsx'

function createEngine(seed: string) {
  const result = createGame(seed)
  if (!result.ok) throw new Error(`Não foi possível criar a fixture ${seed}.`)
  return result.engine
}

function nextFrame() {
  return new Promise<void>((resolve) => globalThis.requestAnimationFrame(() => resolve()))
}

export async function runMapInteractionChecks() {
  const checks: string[] = []
  function check(condition: boolean, message: string) {
    if (!condition) throw new Error(message)
    checks.push(message)
  }

  const host = globalThis.document.createElement('div')
  host.style.cssText = 'position:fixed;inset:0 auto auto 0;width:1100px;height:900px;overflow:auto;z-index:2147483647;background:#10171e;'
  globalThis.document.body.append(host)
  const root = createRoot(host)
  const engine = createEngine('0')
  const game = engine.getSnapshot()
  const before = JSON.stringify(engine.exportState())

  async function settle() {
    await nextFrame()
    await nextFrame()
  }

  async function render(snapshot: GameSnapshot) {
    flushSync(() => root.render(<StrictMode><WorldScreen game={snapshot} /></StrictMode>))
    await settle()
  }

  function canvas() {
    const element = host.querySelector('canvas')
    if (!element) throw new Error('Canvas ausente.')
    return element
  }

  function transform() {
    const context = canvas().getContext('2d')
    if (!context) throw new Error('Contexto 2D ausente.')
    const matrix = context.getTransform()
    return JSON.stringify([matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f].map((value) => Math.round(value * 1e8) / 1e8))
  }

  async function click(selector: string) {
    const element = host.querySelector(selector)
    if (!(element instanceof globalThis.HTMLElement)) throw new Error(`Controle ausente: ${selector}`)
    flushSync(() => element.click())
    await settle()
  }

  function pointFor(tile: GameSnapshot['world']['tiles'][number]) {
    const element = canvas()
    const bounds = element.getBoundingClientRect()
    const context = element.getContext('2d')
    if (!context) throw new Error('Contexto 2D ausente.')
    const matrix = context.getTransform()
    const point = axialToPoint(tile)
    return {
      x: bounds.left + (point.x * matrix.a + matrix.e) * bounds.width / element.width,
      y: bounds.top + (point.y * matrix.d + matrix.f) * bounds.height / element.height,
    }
  }

  async function pointer(x: number, y: number, drag = false) {
    const element = canvas()
    element.setPointerCapture = () => {}
    element.hasPointerCapture = () => false
    const event = { pointerId: 1, isPrimary: true, button: 0, bubbles: true, clientX: x, clientY: y }
    flushSync(() => {
      element.dispatchEvent(new globalThis.PointerEvent('pointerdown', event))
      if (drag) element.dispatchEvent(new globalThis.PointerEvent('pointermove', { ...event, clientX: x + 30, clientY: y + 20 }))
      element.dispatchEvent(new globalThis.PointerEvent('pointerup', { ...event, clientX: x + (drag ? 30 : 0), clientY: y + (drag ? 20 : 0) }))
    })
    await settle()
  }

  async function inspect(tile: GameSnapshot['world']['tiles'][number]) {
    const point = pointFor(tile)
    await pointer(point.x, point.y)
  }

  function land(snapshot: GameSnapshot): GameSnapshot['world']['tiles'][number] & { countryId: Exclude<HexTile['countryId'], null> } {
    const tile = snapshot.world.tiles.find((tile) => tile.terrain !== 'sea')
    if (!tile) throw new Error('Fixture sem terra.')
    return tile
  }

  try {
    await render(game)
    const originalCanvas = canvas()
    const fit = transform()
    await click('button[aria-label="Aumentar zoom"]')
    check(transform() !== fit, 'O controle de zoom altera a câmera real.')
    const zoomed = transform()
    for (const mode of ['Terrenos', 'Províncias', 'Político']) {
      const label = [...host.querySelectorAll('label')].find((label) => label.textContent?.trim() === mode)
      const input = label?.querySelector('input')
      if (!input) throw new Error(`Modo ausente: ${mode}`)
      flushSync(() => input.click())
      await settle()
      check(canvas() === originalCanvas && transform() === zoomed, `${mode} preserva o Canvas e a câmera durante rerender.`)
    }

    await click('button[aria-label="Aumentar zoom"]')
    await click('button[aria-label="Reduzir zoom"]')
    check(transform() === zoomed, 'Zoom de ida e volta mantém a transformação.')
    const resetButton = [...host.querySelectorAll('button')].find((button) => button.textContent === 'Enquadrar')
    if (!resetButton) throw new Error('Controle Enquadrar ausente.')
    flushSync(() => resetButton.click())
    await settle()
    const tile = land(game)
    await inspect(tile)
    check(host.querySelector('#country-panel-title')?.textContent === game.world.countries[tile.countryId]?.name, 'O clique em terra atualiza o país no painel.')
    check(host.textContent?.includes(`Hexágono inspecionado${tile.id}`) === true, 'O clique em terra mantém o hexágono real.')
    const inspectedCamera = transform()
    await click('button[aria-pressed="false"]')
    check(!host.textContent?.includes('Hexágono inspecionado'), 'A lista limpa o destaque hexagonal anterior.')
    check(transform() === inspectedCamera, 'A inspeção por lista preserva a câmera.')

    const sea = game.world.tiles.find((tile) => tile.terrain === 'sea')
    if (!sea) throw new Error('Fixture sem mar.')
    await inspect(sea)
    check(host.querySelector('#country-panel-title')?.textContent === 'Inspeção nacional', 'Mar limpa a inspeção nacional.')
    check(host.textContent?.includes('Mar · Sem país ou província') === true, 'Mar conserva a identificação do hexágono marítimo.')
    const bounds = canvas().getBoundingClientRect()
    await pointer(bounds.left + 1, bounds.top + 1)
    check(!host.textContent?.includes('Hexágono inspecionado'), 'Um clique fora da grade limpa o hexágono e o país.')

    await inspect(tile)
    const point = pointFor(tile)
    const previousCamera = transform()
    await pointer(point.x, point.y, true)
    check(transform() !== previousCamera, 'O arraste move a câmera.')
    check(host.textContent?.includes(`Hexágono inspecionado${tile.id}`) === true, 'O arraste preserva a inspeção anterior.')
    const draggedCamera = transform()
    await click('label:nth-of-type(2) input[name="map-mode"]')
    check(transform() === draggedCamera, 'Trocar modo preserva o deslocamento após arraste.')
    check(engine.getSnapshot() === game && JSON.stringify(engine.exportState()) === before, 'Todas as interações preservam snapshot, revisão, RNG e nação autoritativa.')

    const other = createEngine('32').getSnapshot()
    await render(other)
    check(host.querySelector('#map-title')?.textContent === 'Mapa · Político' && !host.textContent?.includes('Hexágono inspecionado'), 'Uma nova geografia reinicializa modo e inspeção.')
    check(host.querySelector('[aria-label="Zoom 100%"]') !== null, 'Uma nova geografia reinicializa a câmera.')
    const island = other.world.tiles.find((tile) => tile.id === 'hex:80')
    if (!island || island.countryId === null) throw new Error('Ilha da fixture ausente.')
    await inspect(island)
    check(host.querySelector('#country-panel-title')?.textContent === other.world.countries[island.countryId]?.name, 'A ilha usa o proprietário da nova geografia e o callback atual.')
    check(host.textContent?.includes('Terra sem província') === true, 'A ilha sem província é identificada no painel.')
    await render(createEngine('0').getSnapshot())
    check(host.querySelector('#country-panel-title')?.textContent === 'Inspeção nacional', 'Recriar a seed original também limpa o estado visual.')
    return { passed: checks.length, checks }
  } finally {
    flushSync(() => root.unmount())
    host.remove()
  }
}
