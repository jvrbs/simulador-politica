import type { Dispatch } from 'react'
import { mapModes, terrainPalette, unassignedLandColor } from './mapMode.ts'
import type { MapMode } from './mapMode.ts'
import styles from './MapModeSelector.module.css'

interface MapModeSelectorProps {
  mode: MapMode
  onChange: Dispatch<MapMode>
}

export function MapModeSelector({ mode, onChange }: MapModeSelectorProps) {
  return (
    <div className={styles.panel}>
      <fieldset className={styles.modes}>
        <legend>Modo do mapa</legend>
        {Object.entries(mapModes).map(([value, label]) => (
          <label key={value}>
            <input type="radio" name="map-mode" checked={mode === value} onChange={() => onChange(value as MapMode)} />
            {label}
          </label>
        ))}
      </fieldset>
      <div className={styles.legend} aria-label="Legenda do mapa">
        {mode === 'terrain' ? Object.values(terrainPalette).map(({ label, color }) => (
          <span key={label}><i style={{ background: color }} aria-hidden="true" />{label}</span>
        )) : mode === 'province' ? (
          <><span>Fronteira nacional mais espessa que a provincial</span><span><i className={styles.unassigned} style={{ backgroundColor: unassignedLandColor }} aria-hidden="true" />Terra sem província</span></>
        ) : <span>Cores nacionais · Consulte os países na lista.</span>}
      </div>
    </div>
  )
}
