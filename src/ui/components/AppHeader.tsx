import type { ReactNode } from 'react'
import styles from '../styles/layout.module.css'

interface AppHeaderProps {
  children: ReactNode
  showTitle?: boolean
}

export function AppHeader({ children, showTitle = true }: AppHeaderProps) {
  return (
    <header className={styles.topbar}>
      <div className={styles.brand}>
        <svg aria-hidden="true" className={styles.brandMark} width="34" height="34" viewBox="0 0 36 36" fill="none">
          <path d="M18 2.5 31.5 10.25v15.5L18 33.5 4.5 25.75v-15.5L18 2.5Z" />
          <path d="M11 22.5 18 10l7 12.5L18 20l-7 2.5Z" />
        </svg>
        {showTitle && <span>Simulador de Nações</span>}
      </div>
      <div className={styles.headerActions}>{children}</div>
    </header>
  )
}
