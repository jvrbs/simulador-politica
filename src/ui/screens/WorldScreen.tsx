import { useState } from 'react'
import type { GameSnapshot } from '../../engine/model/game.ts'
import { CountryList } from '../features/country/CountryList.tsx'
import { CountryPanel } from '../features/country/CountryPanel.tsx'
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
}

interface WorldView extends MapInspection {
  world: MapWorld
  mode: MapMode
}

function initialView(world: MapWorld): WorldView {
  return { world, mode: 'political', ...emptyInspection }
}

export function WorldScreen({ game }: WorldScreenProps) {
  const { world, selectedPlayerCountryId } = game
  const [view, setView] = useState(() => initialView(world))
  if (view.world !== world) setView(initialView(world))
  const nation = selectedPlayerCountryId === null ? null : world.countries[selectedPlayerCountryId]

  return (
    <>
      <header className={layout.heading}>
        <h1 tabIndex={-1}>Visão do mundo</h1>
        <p><strong>Nação</strong> · {nation?.name ?? 'Nenhuma nação selecionada'}</p>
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
            onInspectHex={(hexId) => setView((current) => ({ ...current, ...inspectHex(world, hexId) }))}
          />
          <CountryList
            countries={world.countries}
            inspectedCountryId={view.inspectedCountryId}
            onInspect={(countryId) => setView((current) => ({ ...current, ...inspectCountry(world, countryId) }))}
          />
        </div>
        <CountryPanel game={game} inspectedCountryId={view.inspectedCountryId} selectedHexId={view.selectedHexId} />
      </div>
    </>
  )
}
