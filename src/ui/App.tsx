import { useEffect, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { createSaveCoordinator } from '../application/saves/saveCoordinator.ts'
import { restoreLocalEngineFromSave } from '../infrastructure/engine/localEngineAdapter.ts'
import { createIndexedDbSaveRepository } from '../infrastructure/persistence/indexedDbSaveRepository.ts'
import { createBrowserSimulationClock } from '../infrastructure/clock/browserSimulationClock.ts'
import { createGameFlow } from './gameFlow.ts'
import type { GameFlow, Screen } from './gameFlow.ts'
import { GameShell } from './screens/GameShell.tsx'
import { MainMenu } from './screens/MainMenu.tsx'
import { NewGame } from './screens/NewGame.tsx'
import { LoadGame } from './screens/LoadGame.tsx'
import { SaveDialog } from './features/saves/SaveDialog.tsx'
import { SaveGameDialog } from './features/saves/SaveGameDialog.tsx'
import slotsStyles from './features/saves/slots.module.css'
import layout from './styles/layout.module.css'

function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' })
  const flow = useRef<GameFlow | null>(null)
  const container = useRef<ComponentRef<'div'>>(null)
  const screenKind = screen.kind

  useEffect(() => {
    const repository = createIndexedDbSaveRepository()
    const saves = createSaveCoordinator(repository, {
      createId: () => globalThis.crypto.randomUUID(),
      now: () => new Date().toISOString(),
      restore: restoreLocalEngineFromSave,
    })
    const controller = createGameFlow(setScreen, createBrowserSimulationClock, saves)
    flow.current = controller
    return () => {
      flow.current = null
      controller.dispose()
      repository.dispose()
    }
  }, [])

  useEffect(() => {
    container.current?.querySelector('h1')?.focus()
  }, [screenKind])

  function returnToMenu() {
    flow.current?.returnToMenu()
  }

  function closeDialog() {
    flow.current?.closeDialog()
  }

  function refreshSlots() {
    void flow.current?.refreshSlots()
  }

  async function startGame(seed: string | undefined) {
    await flow.current?.startGame(seed)
  }

  return (
    <div ref={container}>
      {screen.kind === 'menu' && <MainMenu onNewGame={() => flow.current?.openNewGame()}
        onLoadGame={() => { void flow.current?.openLoadGame() }} />}
      {screen.kind === 'new-game' && (
        <NewGame creation={screen.creation} onCreate={startGame} onBack={returnToMenu} />
      )}
      {screen.kind === 'load-game' && <LoadGame slots={screen.slots} onBack={returnToMenu} onRefresh={refreshSlots}
        onLoad={(slot) => { void flow.current?.load(slot) }} onDelete={(slot, label) => { void flow.current?.delete(slot, label) }} />}
      {screen.kind === 'game' && (
        <GameShell session={screen.session} clock={screen.clock}
          onExit={() => flow.current?.requestExit()}
          onSave={() => { void flow.current?.openSave() }}
          locked={screen.dialog !== null}
          canPlay={() => flow.current?.canPlay(screen.session) === true}
          renderDialog={(snapshot) => {
            if (screen.dialog?.kind === 'save' && snapshot.game) return (
              <SaveGameDialog game={snapshot.game} canSave={snapshot.status === 'ready'} slots={screen.dialog.slots}
                onClose={closeDialog} onRefresh={refreshSlots}
                onSave={(name, slot) => { void flow.current?.save(name, slot) }} />
            )
            if (screen.dialog?.kind === 'exit') return (
              <SaveDialog title="Voltar ao menu?" onClose={closeDialog}>
                <p>Voltar ao menu encerra a sessão. Alterações não salvas podem ser perdidas.</p>
                <div className={slotsStyles.actions}>
                  <button className={layout.secondary} type="button" onClick={closeDialog}>Cancelar</button>
                  <button className={layout.primary} type="button" onClick={returnToMenu}>Sair da partida</button>
                </div>
              </SaveDialog>
            )
          }}
        />
      )}
    </div>
  )
}

export default App
