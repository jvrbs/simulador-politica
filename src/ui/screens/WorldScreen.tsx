import { useMemo } from 'react'
import type { GameSnapshot } from '../../engine/model/game.ts'
import type { Terrain } from '../../engine/model/world.ts'
import { MapCanvas } from '../features/map/MapCanvas.tsx'
import layout from '../styles/layout.module.css'
import styles from './WorldScreen.module.css'

const terrainLabels = {
  field: 'Campo',
  forest: 'Floresta',
  mountain: 'Montanha',
  desert: 'Deserto',
  sea: 'Mar',
} satisfies Record<Terrain, string>

const terrains = Object.keys(terrainLabels) as Terrain[]
const number = new Intl.NumberFormat('pt-BR')

interface WorldScreenProps {
  game: GameSnapshot
}

export function WorldScreen({ game }: WorldScreenProps) {
  const { world, selectedPlayerCountryId } = game
  const counts = useMemo(() => {
    const totals: Record<Terrain, number> = { field: 0, forest: 0, mountain: 0, desert: 0, sea: 0 }
    for (const { terrain } of world.tiles) totals[terrain] += 1
    return totals
  }, [world.tiles])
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
        <MapCanvas world={world} terrainLabels={terrainLabels} />
        <aside className={layout.panel} aria-labelledby="terrain-title">
          <h2 id="terrain-title">Distribuição de terrenos</h2>
          <ul className={styles.terrainList}>
            {terrains.map((terrain) => (
              <li key={terrain}>
                <div className={styles.terrainLabel}>
                  <span>{terrainLabels[terrain]}</span>
                  <strong>{number.format(counts[terrain])}</strong>
                </div>
                <div className={styles.track} aria-hidden="true">
                  <div
                    className={styles[terrain]}
                    style={{ width: `${100 * counts[terrain] / world.tiles.length}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  )
}
