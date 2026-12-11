import type { Dispatch } from 'react'
import type { CountryId } from '../../../engine/model/world.ts'
import type { MapWorld } from '../map/hexLayout.ts'
import styles from './CountryPanel.module.css'

interface CountryListProps {
  countries: MapWorld['countries']
  inspectedCountryId: CountryId | null
  selectedPlayerCountryId?: CountryId | null
  onInspect: Dispatch<CountryId>
}

export function CountryList({ countries, inspectedCountryId, selectedPlayerCountryId, onInspect }: CountryListProps) {
  return (
    <section className={styles.countryList} aria-labelledby="country-list-title">
      <h2 id="country-list-title">Inspecionar países</h2>
      <ul>
        {Object.values(countries).map((country) => country && (
          <li key={country.id}>
            <button type="button" aria-pressed={country.id === inspectedCountryId} onClick={() => onInspect(country.id)}>
              <span className={styles.swatch} style={{ background: country.color }} aria-hidden="true" />
              <span>{country.name}{country.id === selectedPlayerCountryId && (
                <small className={styles.ownCountry}>Minha nação</small>
              )}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
