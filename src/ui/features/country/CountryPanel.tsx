import { useRef, useState } from 'react'
import type { ComponentRef, ReactNode } from 'react'
import type { GameSnapshot } from '../../../engine/model/game.ts'
import type { CountryId, HexId } from '../../../engine/model/world.ts'
import { terrainPalette } from '../map/mapMode.ts'
import layout from '../../styles/layout.module.css'
import styles from './CountryPanel.module.css'
import { NationalOverview, NationalEconomy } from './NationalFigures.tsx'
import { NationalHistory } from './NationalHistory.tsx'
import { NationalPolicies } from './NationalPolicies.tsx'
import type { SubmitEconomicAction } from './NationalPolicies.tsx'
import nationalStyles from './NationalPanel.module.css'

const landTerrains = ['field', 'forest', 'mountain', 'desert'] as const
const number = new Intl.NumberFormat('pt-BR')
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })

export type CountryChoiceFeedback =
  | { status: 'pending'; countryId: CountryId }
  | { status: 'rejected'; countryId: CountryId; message: string }

interface CountryPanelProps {
  game: GameSnapshot
  inspectedCountryId: CountryId | null
  selectedHexId: HexId | null
  choice?: {
    confirming: boolean
    onRequest: () => void
    onCancel: () => void
    onConfirm: () => void
  }
  choiceFeedback?: CountryChoiceFeedback | null
  onEconomicAction?: SubmitEconomicAction
}

export function CountryPanel({ game, inspectedCountryId, selectedHexId, choice, choiceFeedback, onEconomicAction }: CountryPanelProps) {
  const title = useRef<ComponentRef<'h2'>>(null)
  const { world } = game
  const country = inspectedCountryId === null ? undefined : world.countries[inspectedCountryId]
  const stats = inspectedCountryId === null ? undefined : game.countryTerritorialStats[inspectedCountryId]
  const capital = country && world.tiles.find((tile) => tile.id === country.capitalHexId)
  const tile = selectedHexId === null ? undefined : world.tiles.find((tile) => tile.id === selectedHexId)
  const province = tile?.provinceId ? world.provinces[tile.provinceId] : undefined
  const { selectedPlayerCountryId } = game
  const choiceName = choiceFeedback && world.countries[choiceFeedback.countryId]?.name

  return (
    <section className={`${layout.panel} ${styles.panel}`} aria-labelledby="country-panel-title">
      <h2 id="country-panel-title" ref={title} tabIndex={-1}>{country ? <><span className={styles.swatch} style={{ background: country.color }} aria-hidden="true" />{country.name}</> : 'Inspeção nacional'}</h2>
      {country && selectedPlayerCountryId !== null && (
        <p className={styles.countryRole}>
          {country.id === selectedPlayerCountryId ? 'Minha nação · Escolha definitiva nesta partida' : 'Nação estrangeira'}
        </p>
      )}
      {choiceFeedback?.status === 'pending' && <p className={styles.choiceText} role="status">Confirmando {choiceName}…</p>}
      {choiceFeedback?.status === 'rejected' && (
        <p className={styles.choiceText} role="alert">{choiceName && `${choiceName} · `}{choiceFeedback.message}</p>
      )}
      {country && selectedPlayerCountryId === null && choice && (
        <div className={styles.choice}>
          {choice.confirming && (
            <p id="country-choice-warning">
              Escolher <strong>{country.name}</strong>? A escolha é definitiva nesta partida.
            </p>
          )}
          <div className={styles.choiceActions}>
            <button
              type="button"
              className={choice.confirming ? layout.secondary : layout.primary}
              onClick={choice.confirming ? choice.onCancel : choice.onRequest}
            >{choice.confirming ? 'Cancelar' : `Jogar com ${country.name}`}</button>
            {choice.confirming && (
              <button type="button" className={layout.primary} aria-describedby="country-choice-warning" onClick={() => {
                // A confirmação remove os botões. O título do painel é um destino estável.
                title.current?.focus({ preventScroll: true })
                choice.onConfirm()
              }}>
                Confirmar escolha
              </button>
            )}
          </div>
        </div>
      )}
      {country && stats ? (
        <NationalSections key={country.id} game={game} countryId={country.id} onEconomicAction={onEconomicAction}>
          <details open={selectedPlayerCountryId === null} className={nationalStyles.details}>
          <summary>Características geográficas</summary>
          <dl className={styles.facts}>
            <div><dt>Área terrestre</dt><dd>{number.format(stats.area)} hexágonos</dd></div>
            <div><dt>Províncias</dt><dd>{number.format(stats.provinceCount)}</dd></div>
            <div><dt>Terras sem província</dt><dd>{number.format(stats.unassignedLand)} {stats.unassignedLand === 1 ? 'hexágono' : 'hexágonos'}</dd></div>
            <div><dt>Capital</dt><dd>{country.capitalHexId}{capital && ` · q ${capital.q}, r ${capital.r}`}</dd></div>
          </dl>
          <h3>Composição territorial</h3>
          <div className={styles.composition} aria-hidden="true">
            {landTerrains.map((terrain) => (
              <span key={terrain} style={{ background: terrainPalette[terrain].color, width: `${stats.area === 0 ? 0 : 100 * stats.terrainCounts[terrain] / stats.area}%` }} />
            ))}
          </div>
          <ul className={styles.terrainList}>
            {landTerrains.map((terrain) => (
              <li key={terrain}>
                <span><i className={styles.swatch} style={{ background: terrainPalette[terrain].color }} aria-hidden="true" />{terrainPalette[terrain].label}</span>
                <strong>{number.format(stats.terrainCounts[terrain])} · {percent.format(stats.area === 0 ? 0 : stats.terrainCounts[terrain] / stats.area)}</strong>
              </li>
            ))}
          </ul>
          <h3>Potencial natural mensal</h3>
          <dl className={styles.facts}>
            <div><dt>Alimentos</dt><dd>{number.format(stats.foodPotential)} unidades/mês</dd></div>
            <div><dt>Materiais</dt><dd>{number.format(stats.materialPotential)} unidades/mês</dd></div>
          </dl>
          <p className={styles.caption}>Potencial do terreno, antes da produtividade. Os fluxos realizados ficam em Economia.</p>
          </details>
        </NationalSections>
      ) : <p className={styles.caption}>Clique em terra no mapa ou use a lista de países para comparar suas características.</p>}
      {tile && (
        <div className={styles.hex}>
          <h3>Hexágono inspecionado</h3>
          <p>{tile.id} · {terrainPalette[tile.terrain].label} · q {tile.q}, r {tile.r}</p>
          <p>{tile.terrain === 'sea' ? 'Mar · Sem país ou província' : province ? `Província: ${province.name} (${province.id})` : 'Terra sem província'}</p>
        </div>
      )}
    </section>
  )
}

const sectionLabels = { overview: 'Visão geral', economy: 'Economia', policies: 'Políticas', history: 'Histórico' }
const sections = ['overview', 'economy', 'policies', 'history'] as const

function NationalSections({ game, countryId, onEconomicAction, children }: {
  game: GameSnapshot; countryId: CountryId; onEconomicAction?: SubmitEconomicAction; children: ReactNode
}) {
  const [section, setSection] = useState<typeof sections[number]>('overview')
  return <>
    <nav className={nationalStyles.areas} aria-label="Áreas do painel nacional">
      {sections.map((id) => <button key={id} type="button" aria-pressed={id === section}
        aria-controls="national-panel-content" data-national-section={id} onClick={() => setSection(id)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
          event.preventDefault()
          const step = event.key === 'ArrowRight' ? 1 : -1
          const next = sections[(sections.indexOf(id) + step + sections.length) % sections.length]
          setSection(next)
          event.currentTarget.parentElement?.querySelector<globalThis.HTMLButtonElement>(`[data-national-section="${next}"]`)?.focus()
        }}>{sectionLabels[id]}</button>)}
    </nav>
    <div id="national-panel-content" role="region" aria-label={sectionLabels[section]}>
      {section === 'overview' && <><NationalOverview game={game} countryId={countryId} />{children}</>}
      {section === 'economy' && <NationalEconomy game={game} countryId={countryId} />}
      {section === 'policies' && <NationalPolicies game={game} countryId={countryId} onSubmit={onEconomicAction} />}
      {section === 'history' && <NationalHistory game={game} countryId={countryId} />}
    </div>
  </>
}
