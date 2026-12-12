import { createGameSession } from '../application/session/gameSession.ts'
import type { GameSession } from '../application/session/gameSession.ts'
import type { SimulationClock } from '../application/clock/simulationClock.ts'
import type { EnginePort } from '../application/ports/enginePort.ts'
import type { SaveSlot, ValidSaveSlot } from '../application/ports/saveRepository.ts'
import { describeStorageFailure } from '../application/saves/saveCoordinator.ts'
import type { SaveCoordinator } from '../application/saves/saveCoordinator.ts'
import { createLocalEngine } from '../infrastructure/engine/localEngineAdapter.ts'

type GenerationFailure = Extract<ReturnType<typeof createLocalEngine>, { ok: false }>

export type CreationError =
  | { kind: 'empty-seed' }
  | { kind: 'generation'; seed: string; result: GenerationFailure }
  | { kind: 'unexpected'; seed: string | undefined; cause: unknown }

export type Creation =
  | { status: 'idle' }
  | { status: 'creating' }
  | { status: 'failed'; error: CreationError }

type SlotList =
  | { status: 'loading' }
  | { status: 'ready'; entries: readonly SaveSlot[] }
  | { status: 'failed'; message: string; cause: unknown }

type Notice = { kind: 'success' | 'error'; message: string; cause?: unknown }

export interface SlotsState {
  readonly list: SlotList
  readonly pending: 'saving' | 'loading' | 'deleting' | null
  readonly notice?: Notice
}

type GameDialog = { kind: 'save'; slots: SlotsState } | { kind: 'exit' }

export type Screen =
  | { kind: 'menu' }
  | { kind: 'new-game'; creation: Creation }
  | { kind: 'load-game'; slots: SlotsState }
  | { kind: 'game'; session: GameSession; clock: SimulationClock; dialog: GameDialog | null }

function emptySlots(): SlotsState {
  return { list: { status: 'loading' }, pending: null }
}

function randomSeed() {
  const words = globalThis.crypto.getRandomValues(new Uint32Array(2))
  return Array.from(words, (word) => word.toString(16).padStart(8, '0')).join('')
}

const browserDependencies = { createLocalEngine, createGameSession, randomSeed }

export function createGameFlow(
  // eslint-disable-next-line no-unused-vars -- Parâmetro da assinatura do callback de navegação.
  publish: (screen: Screen) => void,
  // eslint-disable-next-line no-unused-vars -- Parâmetro da fábrica do relógio.
  createClock: (session: GameSession) => SimulationClock,
  saves: SaveCoordinator,
  dependencies = browserDependencies,
) {
  let current: Screen = { kind: 'menu' }
  let closed = false

  function show(next: Screen) {
    current = next
    publish(next)
  }

  function closeGame(screen: Screen) {
    if (screen.kind !== 'game') return
    screen.clock.dispose()
    screen.session.dispose()
  }

  function getSlots(): SlotsState | undefined {
    if (current.kind === 'load-game') return current.slots
    if (current.kind === 'game' && current.dialog?.kind === 'save') return current.dialog.slots
  }

  function showSlots(slots: SlotsState) {
    if (current.kind === 'load-game') show({ ...current, slots })
    else if (current.kind === 'game' && current.dialog?.kind === 'save') show({ ...current, dialog: { kind: 'save', slots } })
  }

  async function refreshSlots(slots: SlotsState, notice = slots.notice) {
    const request: SlotsState = { list: { status: 'loading' }, pending: null, notice }
    showSlots(request)
    try {
      const entries = await saves.list()
      if (getSlots() === request) showSlots({ ...request, list: { status: 'ready', entries } })
    } catch (cause) {
      if (getSlots() !== request) return
      const message = describeStorageFailure(cause, 'Não foi possível consultar os saves. Tente novamente.')
      showSlots({ ...request, list: { status: 'failed', message, cause } })
    }
  }

  function beginSlotOperation(slots: SlotsState, pending: NonNullable<SlotsState['pending']>) {
    const request: SlotsState = { list: slots.list, pending }
    showSlots(request)
    return request
  }

  function finishSlotError(request: SlotsState, error: { message: string; cause?: unknown }) {
    if (getSlots() === request) {
      showSlots({ ...request, pending: null, notice: { kind: 'error', message: error.message, cause: error.cause } })
    }
  }

  function containsSlot(slots: SlotsState, slot: SaveSlot) {
    return slots.list.status === 'ready' && slots.list.entries.includes(slot)
  }

  async function openSession(port: EnginePort, expected: Screen) {
    if (closed || current !== expected) {
      port.dispose()
      return
    }
    const session = await dependencies.createGameSession(port)
    if (closed || current !== expected) {
      session.dispose()
      return
    }
    let clock: SimulationClock
    try {
      clock = createClock(session)
    } catch (cause) {
      session.dispose()
      throw cause
    }
    show({ kind: 'game', session, clock, dialog: null })
  }

  return {
    openNewGame() {
      if (!closed && current.kind === 'menu') show({ kind: 'new-game', creation: { status: 'idle' } })
    },
    async openLoadGame() {
      if (closed || current.kind !== 'menu') return
      const slots = emptySlots()
      show({ kind: 'load-game', slots })
      await refreshSlots(slots)
    },
    async refreshSlots() {
      const slots = getSlots()
      if (slots && !slots.pending && slots.list.status !== 'loading') await refreshSlots(slots)
    },
    canPlay(session: GameSession) {
      return !closed && current.kind === 'game' && current.session === session && current.dialog === null
    },
    async openSave() {
      if (closed || current.kind !== 'game' || current.dialog || current.session.getSnapshot().status !== 'ready') return
      current.clock.pause()
      const slots = emptySlots()
      show({ ...current, dialog: { kind: 'save', slots } })
      await refreshSlots(slots)
    },
    closeDialog() {
      if (current.kind !== 'game' || !current.dialog || getSlots()?.pending) return
      show({ ...current, dialog: null })
    },
    requestExit() {
      if (closed || current.kind !== 'game' || current.dialog) return
      current.clock.pause()
      show({ ...current, dialog: { kind: 'exit' } })
    },
    async save(name: string, target?: ValidSaveSlot) {
      if (current.kind !== 'game' || current.dialog?.kind !== 'save') return
      const slots = current.dialog.slots
      if (slots.pending || (target && !containsSlot(slots, target))) return
      const { session } = current
      const request = beginSlotOperation(slots, 'saving')
      const result = await saves.save(session, name, target)
      if (getSlots() !== request) return
      if (!result.ok) finishSlotError(request, result)
      else await refreshSlots(request, { kind: 'success', message: `Partida “${result.name}” salva.` })
    },
    async load(slot: ValidSaveSlot) {
      if (current.kind !== 'load-game' || current.slots.pending || !containsSlot(current.slots, slot)) return
      const request = beginSlotOperation(current.slots, 'loading')
      const expected = current
      const result = await saves.load(slot.key)
      if (!result.ok) {
        finishSlotError(request, result)
        return
      }
      try {
        await openSession(result.port, expected)
      } catch (cause) {
        finishSlotError(request, { message: 'Não foi possível iniciar a sessão restaurada. Tente novamente.', cause })
      }
    },
    async delete(slot: SaveSlot, label: string) {
      if (current.kind !== 'load-game' || current.slots.pending || !containsSlot(current.slots, slot)) return
      const request = beginSlotOperation(current.slots, 'deleting')
      try {
        const result = await saves.delete(slot.key)
        if (getSlots() !== request) return
        const notice: Notice = result === 'deleted'
          ? { kind: 'success', message: `Save “${label}” excluído.` }
          : { kind: 'error', message: 'Este save já não existe.' }
        await refreshSlots(request, notice)
      } catch (cause) {
        finishSlotError(request, { message: describeStorageFailure(cause, 'Não foi possível excluir este save.'), cause })
      }
    },
    async startGame(manualSeed: string | undefined): Promise<void> {
      if (closed || current.kind !== 'new-game' || current.creation.status === 'creating') return
      if (manualSeed === '') {
        show({ kind: 'new-game', creation: { status: 'failed', error: { kind: 'empty-seed' } } })
        return
      }

      const expected: Screen = { kind: 'new-game', creation: { status: 'creating' } }
      show(expected)
      let seed = manualSeed
      try {
        seed ??= dependencies.randomSeed()
        const result = dependencies.createLocalEngine(seed)
        if (!result.ok) {
          show({ kind: 'new-game', creation: { status: 'failed', error: { kind: 'generation', seed, result } } })
          return
        }
        await openSession(result.port, expected)
      } catch (cause) {
        if (!closed && current === expected) {
          show({ kind: 'new-game', creation: { status: 'failed', error: { kind: 'unexpected', seed, cause } } })
        }
      }
    },
    returnToMenu() {
      if (closed || (current.kind === 'new-game' && current.creation.status === 'creating')) return
      if (getSlots()?.pending || (current.kind === 'game' && current.dialog?.kind !== 'exit')) return
      const previous = current
      show({ kind: 'menu' })
      closeGame(previous)
    },
    dispose() {
      closed = true
      const previous = current
      current = { kind: 'menu' }
      closeGame(previous)
    },
  }
}

export type GameFlow = ReturnType<typeof createGameFlow>
