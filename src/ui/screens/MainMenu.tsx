import { engineVersion } from '../../engine/version.ts'
import { AppHeader } from '../components/AppHeader.tsx'
import layout from '../styles/layout.module.css'
import styles from './MainMenu.module.css'

interface MainMenuProps {
  onNewGame: () => void
  onLoadGame: () => void
}

export function MainMenu({ onNewGame, onLoadGame }: MainMenuProps) {
  return (
    <div className={layout.page}>
      <AppHeader showTitle={false}>
        <span className={layout.development}>Desenvolvimento <span>v{engineVersion}</span></span>
      </AppHeader>
      <main className={styles.hero}>
        <section className={styles.intro}>
          <h1 tabIndex={-1}>Simulador <span>de Nações</span></h1>
          <p>Estratégia política em um mundo fictício gerado a cada partida.</p>
          <div className={styles.actions}>
            <button className={layout.primary} type="button" onClick={onNewGame}>
              Nova partida <span aria-hidden="true">→</span>
            </button>
            <button className={layout.secondary} type="button" onClick={onLoadGame}>Carregar partida</button>
          </div>
        </section>
        <div className={styles.illustration} aria-hidden="true">
          <svg viewBox="0 0 460 460" fill="none">
            <circle cx="230" cy="230" r="208" className={styles.outerRing} />
            <g className={styles.globe} transform="rotate(-22 230 230)">
              <circle cx="230" cy="230" r="169" />
              <ellipse cx="230" cy="230" rx="115" ry="169" />
              <ellipse cx="230" cy="230" rx="51" ry="169" />
              <path d="M61 230h338M85 143c80 38 210 38 290 0M85 317c80-38 210-38 290 0M230 61v338" />
            </g>
            <path className={styles.orbit} d="M49 334c17-22 45-50 81-80 96-80 228-150 282-144 29 3 24 29-6 65" />
            <circle cx="130" cy="254" r="4" className={styles.point} />
            <circle cx="412" cy="110" r="4" className={styles.point} />
            <path d="M230 13v20m0 394v20M13 230h20m394 0h20" className={styles.cardinal} />
          </svg>
        </div>
      </main>
      <footer className={styles.footer}>
        <span>Jogo local · Um jogador</span>
      </footer>
    </div>
  )
}
