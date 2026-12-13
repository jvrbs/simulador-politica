import { useState } from 'react'
import type { Dispatch } from 'react'
import type { GameSnapshot } from '../../engine/model/game.ts'
import type { CountryId } from '../../engine/model/world.ts'
import type { SubmitEconomicAction } from '../features/country/NationalPolicies.tsx'
import { CountryList } from '../features/country/CountryList.tsx'
import { CountryPanel } from '../features/country/CountryPanel.tsx'
import type { CountryChoiceFeedback } from '../features/country/CountryPanel.tsx'
import { MapCanvas } from '../features/map/MapCanvas.tsx'
import { emptyInspection, inspectCountry, inspectHex } from '../features/map/inspection.ts'
import type { MapInspection } from '../features/map/inspection.ts'
import type { MapWorld } from '../features/map/hexLayout.ts'
import type { MapMode } from '../features/map/mapMode.ts'
import layout from '../styles/layout.module.css'
import styles from './WorldScreen.module.css'

const number = new Intl.NumberFormat('pt-BR')

interface WorldScreenProps {
  game: GameSnapshot
  onChooseCountry?: Dispatch<CountryId>
  choiceFeedback?: CountryChoiceFeedback | null
  onEconomicAction?: SubmitEconomicAction
}

interface WorldView extends MapInspection {
  world: MapWorld
  mode: MapMode
  confirmingCountryId: CountryId | null
}

function initialView(world: MapWorld): WorldView {
  return { world, mode: 'political', confirmingCountryId: null, ...emptyInspection }
}

export function WorldScreen({ game, onChooseCountry, choiceFeedback, onEconomicAction }: WorldScreenProps) {
  const { world, selectedPlayerCountryId } = game
  const [view, setView] = useState(() => initialView(world))
  if (view.world !== world) setView(initialView(world))
  const nation = selectedPlayerCountryId === null ? null : world.countries[selectedPlayerCountryId]
  const { confirmingCountryId, inspectedCountryId } = view

  function updateInspection(inspection: MapInspection) {
    setView((current) => ({
      ...current,
      ...inspection,
      confirmingCountryId: inspection.inspectedCountryId === current.inspectedCountryId
        ? current.confirmingCountryId : null,
    }))
  }

  function cancelChoice() {
    setView((current) => ({ ...current, confirmingCountryId: null }))
  }

  const choice = onChooseCountry && selectedPlayerCountryId === null && choiceFeedback?.status !== 'pending'
    && inspectedCountryId !== null && world.countries[inspectedCountryId] ? {
      confirming: confirmingCountryId === inspectedCountryId,
      onRequest: () => setView((current) => ({ ...current, confirmingCountryId: inspectedCountryId })),
      onCancel: cancelChoice,
      onConfirm: () => {
        if (confirmingCountryId === inspectedCountryId) {
          cancelChoice()
          onChooseCountry(confirmingCountryId)
        }
      },
    } : undefined

  return (
    <>
      <header className={layout.heading}>
        <h1 tabIndex={-1}>Visão do mundo</h1>
        <p aria-live="polite"><strong>{nation ? 'Minha nação' : 'Nação'}</strong> · {nation?.name ?? 'Nenhuma nação selecionada'}</p>
      </header>
      <dl className={styles.stats}>
        <div><dt>Dimensões</dt><dd>{world.width} × {world.height}</dd></div>
        <div><dt>Hexágonos</dt><dd>{number.format(world.tiles.length)}</dd></div>
        <div><dt>Países</dt><dd>{number.format(Object.keys(world.countries).length)}</dd></div>
        <div><dt>Províncias</dt><dd>{number.format(Object.keys(world.provinces).length)}</dd></div>
      </dl>
      <div className={styles.exploration}>
        <div className={styles.mapColumn}>
          <MapCanvas
            world={world}
            mode={view.mode}
            inspectedCountryId={view.inspectedCountryId}
            selectedHexId={view.selectedHexId}
            onModeChange={(mode) => setView((current) => ({ ...current, mode }))}
            onInspectHex={(hexId) => updateInspection(inspectHex(world, hexId))}
          />
          <CountryList
            countries={world.countries}
            inspectedCountryId={view.inspectedCountryId}
            selectedPlayerCountryId={selectedPlayerCountryId}
            onInspect={(countryId) => updateInspection(inspectCountry(world, countryId))}
          />
        </div>
        <CountryPanel
          game={game}
          inspectedCountryId={view.inspectedCountryId ?? (view.selectedHexId === null ? selectedPlayerCountryId : null)}
          selectedHexId={view.selectedHexId}
          choice={choice}
          choiceFeedback={choiceFeedback}
          onEconomicAction={onEconomicAction}
        />
      </div>
    </>
  )
}
