import { StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import type { EnginePort } from '../../src/application/ports/enginePort.ts'
import { createGameSession } from '../../src/application/session/gameSession.ts'
import type { GameSession } from '../../src/application/session/gameSession.ts'
import type { GameCommand } from '../../src/engine/core/game.ts'
import { createBrowserSimulationClock } from '../../src/infrastructure/clock/browserSimulationClock.ts'
import { createLocalEngine } from '../../src/infrastructure/engine/localEngineAdapter.ts'
import { GameShell } from '../../src/ui/screens/GameShell.tsx'

function localPort() {
  const result = createLocalEngine('0')
  if (!result.ok) throw new Error('Não foi possível gerar a seed 0.')
  return result.port
}

function gate() {
  let open = () => {}
  const promise = new Promise<void>((resolve) => { open = resolve })
  return { promise, open }
}

export async function runCountryChoiceChecks() {
  const checks: string[] = []
  function check(condition: boolean, message: string) {
    if (!condition) throw new Error(message)
    checks.push(message)
  }

  const host = globalThis.document.createElement('div')
  host.style.cssText = 'position:fixed;inset:0 auto auto 0;width:1100px;height:900px;overflow:auto;background:#10171e;'
  globalThis.document.body.append(host)
  const root = createRoot(host)
  let active: GameSession | undefined
  let activeClock: ReturnType<typeof createBrowserSimulationClock> | undefined

  async function settle() {
    await new Promise<void>((resolve) => globalThis.requestAnimationFrame(() => resolve()))
    await new Promise<void>((resolve) => globalThis.requestAnimationFrame(() => resolve()))
  }

  async function mount(port: EnginePort) {
    activeClock?.dispose()
    active?.dispose()
    const session = await createGameSession(port)
    const clock = createBrowserSimulationClock(session)
    active = session
    activeClock = clock
    flushSync(() => root.render(<StrictMode><GameShell session={session} clock={clock} onExit={() => {
      clock.dispose()
      session.dispose()
      root.render(null)
    }} /></StrictMode>))
    await settle()
    return session
  }

  function findButton(name: string) {
    return [...host.querySelectorAll('button')].find(
      (button) => button.textContent?.trim().replace(/^←\s*/, '').startsWith(name) || button.getAttribute('aria-label') === name,
    )
  }

  async function click(name: string, twice = false) {
    const button = findButton(name)
    if (!button) throw new Error(`Botão ausente: ${name}`)
    flushSync(() => {
      button.click()
      if (twice) button.click()
    })
    await settle()
  }

  function camera() {
    const context = host.querySelector('canvas')?.getContext('2d')
    if (!context) throw new Error('Contexto do mapa ausente.')
    return context.getTransform().toString()
  }

  function has(text: string) {
    return host.textContent?.includes(text) === true
  }

  async function confirmArra() {
    await click('Arraélia')
    await click('Jogar com Arraélia')
    await click('Confirmar escolha')
  }

  try {
    const calls: GameCommand[] = []
    const delayed = gate()
    const port = localPort()
    const session = await mount({
      ...port,
      async dispatch(command) {
        calls.push(command)
        await delayed.promise
        return port.dispatch(command)
      },
    })
    const initial = session.getSnapshot()
    const before = await session.exportState()
    check(before.revision === 0 && before.selectedPlayerCountryId === null && !findButton('Jogar com'), 'A partida começa sem nação e sem ação antes de inspecionar.')
    await click('Arraélia')
    await click('Jogar com Arraélia')
    check(calls.length === 0 && has('Escolher Arraélia?'), 'Abrir a confirmação mostra Arraélia e não envia comandos.')
    await click('Cancelar')
    check(!findButton('Confirmar escolha') && session.getSnapshot() === initial && calls.length === 0, 'Cancelar preserva o snapshot e não envia comandos.')
    await click('Jogar com Arraélia')
    await click('Celseena')
    check(!findButton('Confirmar escolha') && !!findButton('Jogar com Celseena') && calls.length === 0, 'Mudar de inspeção encerra a confirmação anterior.')
    await click('Arraélia')
    await click('Aumentar zoom')
    const terrain = [...host.querySelectorAll('label')].find((label) => label.textContent?.trim() === 'Terrenos')?.querySelector('input')
    if (!terrain) throw new Error('Modo Terrenos ausente.')
    flushSync(() => terrain.click())
    await settle()
    const map = host.querySelector('canvas')
    const beforePan = camera()
    map?.dispatchEvent(new globalThis.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await settle()
    const zoomed = camera()

    await click('Jogar com Arraélia')
    await click('Confirmar escolha', true)
    const confirmedCommand = calls[0]
    if (confirmedCommand?.type !== 'choose-country') throw new Error('Comando de escolha ausente.')
    const confirmed = confirmedCommand.countryId
    check(calls.length === 1 && confirmed === before.world.countries[confirmed]?.id
      && before.world.countries[confirmed]?.name === 'Arraélia', 'Dois cliques na confirmação enviam apenas o ID da nação exibida.')
    check(has('Confirmando Arraélia') && !findButton('Jogar com') && session.getSnapshot() === initial, 'Enquanto aguarda, a UI informa qual país foi enviado e preserva o snapshot publicado.')
    delayed.open()
    const after = await session.exportState()
    await settle()
    check(after.revision === 1 && after.selectedPlayerCountryId === confirmed
      && JSON.stringify(after.rngState) === JSON.stringify(before.rngState), 'A confirmação publica apenas uma revisão e preserva o PRNG.')
    check(zoomed !== beforePan && session.getSnapshot().game?.world === initial.game?.world && map === host.querySelector('canvas')
      && camera() === zoomed && host.querySelector('#map-title')?.textContent === 'Mapa · Terrenos'
      && host.querySelector('button[aria-pressed="true"]')?.textContent?.includes('Arraélia') === true,
    'A publicação conserva geografia, Canvas, câmera, modo e inspeção.')
    check(has('Minha nação · Arraélia') && has('Escolha definitiva nesta partida'), 'O cabeçalho e o painel exibem a nação publicada.')
    await click('Celseena')
    check(has('Minha nação · Arraélia') && has('Nação estrangeira') && !findButton('Jogar com'), 'Inspecionar Celseena preserva Arraélia e não oferece troca.')
    check(JSON.stringify(await session.exportState()) === JSON.stringify(after), 'A inspeção estrangeira preserva revisão e PRNG.')

    const rejectPort = localPort()
    let attempts = 0
    const rejected = await mount({
      ...rejectPort,
      async dispatch(command) {
        attempts += 1
        if (attempts === 1) return { ok: false, revision: 0, code: 'country-not-found', message: 'País indisponível no teste.' }
        return rejectPort.dispatch(command)
      },
    })
    await confirmArra()
    check(has('País indisponível no teste.') && !!findButton('Jogar com Arraélia') && rejected.getSnapshot().game?.revision === 0,
      'Uma rejeição mostra a mensagem do comando, mantém a revisão e reabre a ação.')
    await confirmArra()
    check(attempts === 2 && rejected.getSnapshot().game?.revision === 1, 'Uma nova confirmação pode ser aceita depois de uma rejeição.')

    const failingPort = localPort()
    let applied = false
    const failed = await mount({
      ...failingPort,
      async dispatch(command) {
        const result = await failingPort.dispatch(command)
        applied = result.ok
        return result
      },
      async getSnapshot() {
        if (applied) throw new Error('Falha controlada depois da execução do comando.')
        return failingPort.getSnapshot()
      },
    })
    await confirmArra()
    check(applied && failed.getSnapshot().status === 'failed' && failed.getSnapshot().game?.revision === 0
      && has('último snapshot confirmado') && !findButton('Jogar com'),
    'Se a leitura falha depois da execução, a tela só mostra o snapshot confirmado e bloqueia novos comandos.')

    const late = gate()
    const lateFinished = gate()
    const waitingPort = localPort()
    const waiting = await mount({
      ...waitingPort,
      async dispatch() {
        await late.promise
        lateFinished.open()
        return { ok: false, revision: 0, code: 'country-not-found', message: 'Resposta atrasada.' }
      },
    })
    await confirmArra()
    check(has('Confirmando Arraélia'), 'O estado pendente fica visível antes de voltar ao menu.')
    await click('Voltar ao menu')
    const fresh = await mount(localPort())
    late.open()
    await lateFinished.promise
    await settle()
    check(waiting.getSnapshot().status === 'disposed' && fresh.getSnapshot().game?.revision === 0
      && fresh.getSnapshot().game?.selectedPlayerCountryId === null && !has('Resposta atrasada.') && !has('Confirmando Arraélia'),
    'Encerrar durante a operação isola a nova partida de resultados tardios.')
    return { passed: checks.length, checks }
  } finally {
    activeClock?.dispose()
    active?.dispose()
    flushSync(() => root.unmount())
    host.remove()
  }
}
