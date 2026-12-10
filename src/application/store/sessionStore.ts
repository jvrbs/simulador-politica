import type { GameSnapshot } from '../../engine/model/game.ts'

export type SessionSnapshot =
  | { readonly status: 'ready'; readonly game: GameSnapshot }
  | { readonly status: 'failed'; readonly game: GameSnapshot; readonly message: string }
  | { readonly status: 'disposed'; readonly game: null }

export type SessionListener = () => void

export function createSessionStore(initial: GameSnapshot) {
  let snapshot: SessionSnapshot = Object.freeze({ status: 'ready', game: initial })
  const subscriptions = new Map<symbol, SessionListener>()

  return {
    getSnapshot(): SessionSnapshot {
      return snapshot
    },
    subscribe(listener: SessionListener): () => void {
      if (snapshot.status === 'disposed') return () => {}
      const subscription = Symbol()
      subscriptions.set(subscription, listener)
      return () => {
        subscriptions.delete(subscription)
      }
    },
    publish(next: SessionSnapshot) {
      if (next.status === snapshot.status && next.game === snapshot.game) return
      snapshot = Object.freeze(next)
      for (const subscription of [...subscriptions.keys()]) {
        const listener = subscriptions.get(subscription)
        if (!listener) continue
        try {
          listener()
        } catch (error) {
          globalThis.console.error('Falha ao notificar um observador da sessão.', error)
        }
      }
    },
    clearListeners() {
      subscriptions.clear()
    },
  }
}
