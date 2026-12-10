import { gameSchemaVersion } from '../model/game.ts'
import type { DeepReadonly, GameConfig, GameSnapshot, GameState } from '../model/game.ts'
import type { CountryId } from '../model/world.ts'
import { createRandom } from '../random/random.ts'
import { getAllCountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'
import { generateGeographicWorld } from '../world/generateGeographicWorld.ts'
import type { GeographicWorldResult } from '../world/generateGeographicWorld.ts'

export type GameCommand = { readonly type: 'choose-country'; readonly countryId: CountryId }

type CommandErrorCode = 'invalid-command' | 'unknown-command' | 'invalid-country-id'
  | 'country-not-found' | 'country-already-chosen'

export type CommandResult =
  | { readonly ok: true; readonly revision: number; readonly events: readonly [] }
  | { readonly ok: false; readonly code: CommandErrorCode; readonly message: string; readonly revision: number }

export type GameEngine = ReturnType<typeof createEngine>

export type GameCreationResult =
  | { readonly ok: true; readonly engine: GameEngine }
  | Extract<GeographicWorldResult, { ok: false }>

type PrivateState = DeepReadonly<GameState>

// Apenas dados acíclicos, produzidos e possuídos pelo motor.
function freezeOwnedData(value: object): void {
  const children: unknown[] = Object.values(value)
  for (const child of children) {
    if (typeof child === 'object' && child !== null) freezeOwnedData(child)
  }
  Object.freeze(value)
}

function isCountryId(value: unknown): value is CountryId {
  return typeof value === 'string' && value.startsWith('country:') && value.length > 'country:'.length
}

function copyState(state: PrivateState): GameState {
  const { terrain, provinceSize } = state.config
  const { world } = state
  return {
    ...state,
    rngState: { ...state.rngState },
    config: {
      terrain: { ...terrain, water: { ...terrain.water }, landTargets: { ...terrain.landTargets } },
      provinceSize: { ...provinceSize },
    },
    world: {
      ...world,
      tiles: world.tiles.map((tile) => ({ ...tile })),
      countries: Object.fromEntries(Object.entries(world.countries).map(([id, country]) => [id, country && { ...country }])),
      provinces: Object.fromEntries(Object.entries(world.provinces).map(([id, province]) => [id, province && { ...province }])),
    },
  }
}

function createEngine(initialState: PrivateState, countryTerritorialStats: GameSnapshot['countryTerritorialStats']) {
  function snapshotOf(state: PrivateState): GameSnapshot {
    return Object.freeze({
      seed: state.seed,
      revision: state.revision,
      selectedPlayerCountryId: state.selectedPlayerCountryId,
      world: state.world,
      countryTerritorialStats,
    })
  }

  let current = { state: initialState, snapshot: snapshotOf(initialState) }

  function reject(code: CommandErrorCode, message: string): CommandResult {
    return { ok: false, code, message, revision: current.state.revision }
  }

  return {
    dispatch(command: unknown): CommandResult {
      if (typeof command !== 'object' || command === null || Array.isArray(command)) {
        return reject('invalid-command', 'O comando deve ser um objeto com um tipo.')
      }
      const type: unknown = Object.getOwnPropertyDescriptor(command, 'type')?.value
      if (typeof type !== 'string') {
        return reject('invalid-command', 'O comando deve informar o tipo como texto.')
      }
      if (type !== 'choose-country') {
        return reject('unknown-command', 'Tipo de comando desconhecido.')
      }
      const countryIdProperty = Object.getOwnPropertyDescriptor(command, 'countryId')
      if (!countryIdProperty || !('value' in countryIdProperty)) {
        return reject('invalid-command', 'O comando de escolha deve informar o identificador do país.')
      }
      const countryId: unknown = countryIdProperty.value
      if (!isCountryId(countryId)) {
        return reject('invalid-country-id', 'O identificador deve começar com country: e ter um sufixo.')
      }
      const { state } = current
      if (!Object.hasOwn(state.world.countries, countryId)) {
        return reject('country-not-found', 'O país informado não existe nesta partida.')
      }
      if (state.selectedPlayerCountryId !== null) {
        return reject('country-already-chosen', 'A nação desta partida já foi escolhida.')
      }

      const nextState: PrivateState = {
        ...state,
        revision: state.revision + 1,
        selectedPlayerCountryId: countryId,
      }
      current = { state: nextState, snapshot: snapshotOf(nextState) }
      return { ok: true, revision: nextState.revision, events: [] }
    },
    getSnapshot(): GameSnapshot {
      return current.snapshot
    },
    exportState(): GameState {
      return copyState(current.state)
    },
  }
}

export function createGame(seed: string, config: Partial<GameConfig> = {}): GameCreationResult {
  const geographic = generateGeographicWorld(seed, config.terrain, config.provinceSize)
  if (!geographic.ok) return geographic

  const { world, terrain, provinceGeneration } = geographic
  const countryTerritorialStats = getAllCountryTerritorialStats(world)
  freezeOwnedData(world)
  freezeOwnedData(countryTerritorialStats)

  const initialState: PrivateState = {
    schemaVersion: gameSchemaVersion,
    seed: geographic.seed,
    config: {
      terrain: { width: terrain.width, height: terrain.height, ...terrain.generation.settings },
      provinceSize: provinceGeneration.size,
    },
    rngState: createRandom(JSON.stringify(['simulation', 1, geographic.seed])).getState(),
    revision: 0,
    selectedPlayerCountryId: null,
    world,
  }
  return { ok: true, engine: createEngine(initialState, countryTerritorialStats) }
}
