import { useEffect, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { createGameFlow } from './gameFlow.ts'
import type { GameFlow, Screen } from './gameFlow.ts'
import { GameShell } from './screens/GameShell.tsx'
import { MainMenu } from './screens/MainMenu.tsx'
import { NewGame } from './screens/NewGame.tsx'

function App() {
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' })
  const flow = useRef<GameFlow | null>(null)
  const container = useRef<ComponentRef<'div'>>(null)
  const screenKind = screen.kind

  useEffect(() => {
    const controller = createGameFlow(setScreen)
    flow.current = controller
    return () => {
      flow.current = null
      controller.dispose()
    }
  }, [])

  useEffect(() => {
    container.current?.querySelector('h1')?.focus()
  }, [screenKind])

  function returnToMenu() {
    flow.current?.returnToMenu()
  }

  async function startGame(seed: string | undefined) {
    await flow.current?.startGame(seed)
  }

  return (
    <div ref={container}>
      {screen.kind === 'menu' && <MainMenu onNewGame={() => flow.current?.openNewGame()} />}
      {screen.kind === 'new-game' && (
        <NewGame creation={screen.creation} onCreate={startGame} onBack={returnToMenu} />
      )}
      {screen.kind === 'game' && <GameShell session={screen.session} onExit={returnToMenu} />}
    </div>
  )
}

export default App
