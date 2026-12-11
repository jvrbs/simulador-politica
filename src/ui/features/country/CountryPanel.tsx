import type { GameSnapshot } from '../../../engine/model/game.ts'
import type { CountryId, HexId } from '../../../engine/model/world.ts'
import { terrainPalette } from '../map/mapMode.ts'
import layout from '../../styles/layout.module.css'
import styles from './CountryPanel.module.css'

const landTerrains = ['field', 'forest', 'mountain', 'desert'] as const
const number = new Intl.NumberFormat('pt-BR')
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })

interface CountryPanelProps {
  game: GameSnapshot
  inspectedCountryId: CountryId | null
  selectedHexId: HexId | null
}

export function CountryPanel({ game, inspectedCountryId, selectedHexId }: CountryPanelProps) {
  const { world } = game
  const country = inspectedCountryId === null ? undefined : world.countries[inspectedCountryId]
  const stats = inspectedCountryId === null ? undefined : game.countryTerritorialStats[inspectedCountryId]
  const capital = country && world.tiles.find((tile) => tile.id === country.capitalHexId)
  const tile = selectedHexId === null ? undefined : world.tiles.find((tile) => tile.id === selectedHexId)
  const province = tile?.provinceId ? world.provinces[tile.provinceId] : undefined

  return (
    <section className={`${layout.panel} ${styles.panel}`} aria-labelledby="country-panel-title">
      <h2 id="country-panel-title">{country ? <><span className={styles.swatch} style={{ background: country.color }} aria-hidden="true" />{country.name}</> : 'Inspeção nacional'}</h2>
      {country && stats ? (
        <>
          <p className={styles.caption}>Características geográficas</p>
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
          <p className={styles.caption}>Potencial do terreno, antes de produtividade e modificadores. A produção efetiva ainda não é simulada.</p>
        </>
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
