import { useId, useSyncExternalStore } from 'react'
import { clockConfig } from '../../../application/clock/clockConfig.ts'
import type { SimulationClock, SimulationClockSnapshot } from '../../../application/clock/simulationClock.ts'
import type { GameDate as LogicalDate } from '../../../engine/model/calendar.ts'
import layout from '../../styles/layout.module.css'
import { GameDate } from './GameDate.tsx'
import styles from './TimeControls.module.css'

const statusText = {
  'awaiting-country': 'Pausado. Escolha sua nação para iniciar o tempo.',
  paused: 'Pausado.',
  running: 'Em execução.',
  hidden: 'Pausado porque a aba ficou oculta.',
  disposed: 'Partida encerrada.',
}

function describeClock(snapshot: SimulationClockSnapshot) {
  return snapshot.status === 'blocked' ? snapshot.message : statusText[snapshot.status]
}

interface Props {
  clock: SimulationClock
  date: LogicalDate
  locked?: boolean
  canPlay?: () => boolean
}

export function TimeControls({ clock, date, locked, canPlay }: Props) {
  const snapshot = useSyncExternalStore(clock.subscribe, clock.getSnapshot)
  const statusId = useId()
  const running = snapshot.status === 'running'
  const canToggle = running || snapshot.status === 'paused'

  return (
    <section className={styles.bar} aria-label="Tempo da partida">
      <div className={styles.date}>
        <span className={styles.label}>Data mundial</span>
        <GameDate date={date} />
      </div>
      <div className={styles.controls}>
        <button
          className={running ? layout.secondary : layout.primary}
          type="button"
          disabled={!canToggle || locked}
          onClick={() => {
            if (canPlay?.() === false) return
            if (running) clock.pause()
            else clock.resume()
          }}
          aria-describedby={statusId}
        >
          {running ? 'Pausar' : 'Reproduzir'}
        </button>
        <label className={styles.speed}>
          Velocidade
          <select
            className={styles.select}
            value={snapshot.speed}
            disabled={locked || snapshot.status === 'blocked' || snapshot.status === 'disposed'}
            aria-describedby={statusId}
            onChange={(event) => {
              if (canPlay?.() === false) return
              const speed = clockConfig.speeds.find((option) => option === Number(event.target.value))
              if (speed !== undefined) clock.setSpeed(speed)
            }}
          >
            {clockConfig.speeds.map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
          </select>
        </label>
      </div>
      <p className={styles.status} id={statusId} role="status">
        {describeClock(snapshot)}{snapshot.finishingAdvance && ' Concluindo o avanço já enviado.'}
      </p>
    </section>
  )
}
