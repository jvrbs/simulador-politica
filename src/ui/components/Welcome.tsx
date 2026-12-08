import styles from './Welcome.module.css'

interface WelcomeProps {
  title: string
  description: string
}

export function Welcome({ title, description }: WelcomeProps) {
  return (
    <section className={styles.content}>
      <h1>{title}</h1>
      <p>{description}</p>
    </section>
  )
}
