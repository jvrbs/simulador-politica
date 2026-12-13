import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { initialTerrainConfig } from '../../engine/config/terrain.ts'
import { initialTileCount } from '../../engine/config/world.ts'
import { AppHeader } from '../components/AppHeader.tsx'
import type { Creation, CreationError, GameFlow } from '../gameFlow.ts'
import layout from '../styles/layout.module.css'
import styles from './NewGame.module.css'

interface NewGameProps {
  creation: Creation
  onCreate: GameFlow['startGame']
  onBack: () => void
}

const number = new Intl.NumberFormat('pt-BR')
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })

function describeError(error: CreationError): string {
  if (error.kind === 'empty-seed') return 'Informe ao menos um caractere para usar uma seed manual.'
  if (error.kind === 'unexpected') return 'A partida não pôde ser inicializada. Tente gerar o mundo novamente.'

  const { result } = error
  switch (result.stage) {
    case 'validation':
      return result.failure.errors[0]?.message ?? 'O mundo gerado não passou pela validação.'
    case 'national':
    case 'identities':
    case 'provincial':
      return result.failure.message
    case 'territorial': {
      const lastFailure = result.failure.batches.at(-1)?.failure
      if (lastFailure && 'message' in lastFailure) return lastFailure.message
      return 'A geração do território não encontrou um mundo válido no limite de tentativas. Tente outra seed.'
    }
  }
}

export function NewGame({ creation, onCreate, onBack }: NewGameProps) {
  const [mode, setMode] = useState<'random' | 'manual'>('random')
  const [manualSeed, setManualSeed] = useState('')
  const creating = creation.status === 'creating'

  function submit(event: SubmitEvent) {
    event.preventDefault()
    void onCreate(mode === 'manual' ? manualSeed : undefined)
  }

  return (
    <div className={layout.page}>
      <AppHeader>
        <button className={layout.secondary} type="button" onClick={onBack} disabled={creating}>
          <span aria-hidden="true">←</span> Voltar ao menu
        </button>
      </AppHeader>
      <main className={layout.content}>
        <header className={layout.heading}>
          <h1 tabIndex={-1}>Nova partida</h1>
          <p>Use uma seed para reproduzir o mesmo mundo no perfil padrão.</p>
        </header>
        <div className={styles.setup}>
          <section className={layout.panel} aria-labelledby="seed-title">
            <h2 id="seed-title">Seed do mundo</h2>
            <form onSubmit={submit}>
              <fieldset className={styles.options} disabled={creating} aria-busy={creating}>
                <legend className={layout.visuallyHidden}>Modo da seed</legend>
                <label className={styles.option}>
                  <input type="radio" name="seed-mode" value="random" checked={mode === 'random'} onChange={() => setMode('random')} />
                  <span><strong>Aleatória</strong><small>O jogo escolhe a seed ao gerar o mundo.</small></span>
                </label>
                <label className={styles.option}>
                  <input type="radio" name="seed-mode" value="manual" checked={mode === 'manual'} onChange={() => setMode('manual')} />
                  <span><strong>Manual</strong><small>Use uma seed de sua escolha.</small></span>
                </label>
                {mode === 'manual' && (
                  <div className={styles.seedField}>
                    <label htmlFor="manual-seed">Digite a seed</label>
                    <input
                      id="manual-seed"
                      type="text"
                      value={manualSeed}
                      onChange={(event) => setManualSeed(event.currentTarget.value)}
                      aria-describedby="seed-help"
                      spellCheck={false}
                      autoComplete="off"
                      required
                    />
                    <small id="seed-help">Informe ao menos um caractere. Espaços, acentos e maiúsculas são preservados.</small>
                  </div>
                )}
              </fieldset>
              {creation.status === 'failed' && (
                <div role="alert" className={layout.alert}>
                  <strong>Não foi possível criar o mundo.</strong>
                  <p>{describeError(creation.error)}</p>
                  {'seed' in creation.error && creation.error.seed !== undefined && (
                    <p>Seed usada <code className={layout.seedValue}>{creation.error.seed}</code></p>
                  )}
                </div>
              )}
              <div className={styles.formActions}>
                <button className={layout.primary} type="submit" disabled={creating}>
                  Gerar mundo <span aria-hidden="true">→</span>
                </button>
                {creating && <span role="status">Gerando o mundo…</span>}
              </div>
            </form>
          </section>
          <aside className={layout.panel} aria-labelledby="profile-title">
            <h2 id="profile-title">Perfil padrão</h2>
            <dl className={styles.profile}>
              <div><dt>Dimensões</dt><dd>{initialTerrainConfig.width} × {initialTerrainConfig.height}</dd></div>
              <div><dt>Hexágonos</dt><dd>{number.format(initialTileCount)}</dd></div>
              <div><dt>Países</dt><dd>{number.format(initialTerrainConfig.countryCount)}</dd></div>
              <div><dt>Alvo de água</dt><dd>{percent.format(initialTerrainConfig.water.target)}</dd></div>
            </dl>
          </aside>
        </div>
      </main>
    </div>
  )
}
