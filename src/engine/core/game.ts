import { initializeGovernors } from '../ai/governors.ts'
import { copyBalanceConfig, initialBalanceConfig, nationalInitializationVersion, readBalanceConfig } from '../config/balance.ts'
import { calendarConfig } from '../config/calendar.ts'
import { appendDecision, copyDecisionJournal, recordDecision } from '../model/decisionJournal.ts'
import { copyCountryNationalState } from '../model/countryNationalState.ts'
import { copyGameConfig, gameSchemaVersion } from '../model/game.ts'
import type { DeepReadonly, GameConfig, GameSnapshot, GameState } from '../model/game.ts'
import { copyGovernors } from '../model/governor.ts'
import { copyMonthlyClosing } from '../model/monthlyClosing.ts'
import { isCountryId } from '../model/world.ts'
import type { CountryId } from '../model/world.ts'
import { createRandom } from '../random/random.ts'
import { getAllCountryNationalIndicators } from '../selectors/countryNationalIndicators.ts'
import { getAllCountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'
import { preparePlayerEconomicAction } from '../systems/economicActions.ts'
import type { EconomicActionAvailability, EconomicActionCommand } from '../systems/economicActions.ts'
import { closeReachedMonths, projectMonthlyClosing } from '../systems/monthlyClosing.ts'
import { generateGeographicWorld } from '../world/generateGeographicWorld.ts'
import type { GeographicWorldResult } from '../world/generateGeographicWorld.ts'
import type { WorldValidationIssue } from '../world/validateWorld.ts'
import { dayToDate, maxGameDay } from './calendar.ts'
import { validateGameState } from './gameStateValidation.ts'
import type { GameStateFailure } from './gameStateValidation.ts'
import { initializeNationalStates } from './initializeNationalStates.ts'

export type GameCommand =
  | { readonly type: 'choose-country'; readonly countryId: CountryId }
  | { readonly type: 'advance-days'; readonly days: number }
  | EconomicActionCommand

type CommandErrorCode = 'invalid-command' | 'unknown-command' | 'invalid-country-id'
  | 'country-not-found' | 'country-already-chosen' | 'invalid-days' | 'country-not-chosen'
  | 'day-limit-exceeded' | 'revision-limit-exceeded'
  | Extract<EconomicActionAvailability, { ok: false }>['code']

export type CommandResult =
  // daysAdvanced está presente em todo avanço aceito.
  | { readonly ok: true; readonly revision: number; readonly events: readonly []; readonly daysAdvanced?: number }
  | { readonly ok: false; readonly code: CommandErrorCode; readonly message: string; readonly revision: number; readonly remainingMonths?: number }

export type GameEngine = ReturnType<typeof createEngine>

type NationalCreationFailure =
  | { readonly reason: 'invalid-config'; readonly path: string; readonly message: string }
  | Omit<Extract<ReturnType<typeof initializeNationalStates>, { ok: false }>, 'ok'>

export type GameCreationResult =
  | { readonly ok: true; readonly engine: GameEngine }
  | Extract<GeographicWorldResult, { ok: false }>
  | {
    readonly ok: false
    readonly stage: 'national'
    readonly seed: string
    readonly failure: NationalCreationFailure
  }

export type GameRestoreResult =
  | { readonly ok: true; readonly engine: GameEngine; readonly warnings: readonly WorldValidationIssue[] }
  | GameStateFailure

type PrivateState = DeepReadonly<GameState>

// Apenas dados acíclicos, produzidos e possuídos pelo motor.
function freezeOwnedData(value: object): void {
  if (Object.isFrozen(value)) return
  const children: unknown[] = Object.values(value)
  for (const child of children) {
    if (typeof child === 'object' && child !== null) freezeOwnedData(child)
  }
  Object.freeze(value)
}

function copyState(state: PrivateState): GameState {
  const { world } = state
  return {
    ...state,
    rngState: { ...state.rngState },
    config: copyGameConfig(state.config),
    governors: copyGovernors(state.governors),
    decisionJournal: copyDecisionJournal(state.decisionJournal),
    lastMonthlyClosing: state.lastMonthlyClosing && copyMonthlyClosing(state.lastMonthlyClosing),
    countryNationalStates: Object.fromEntries(
      Object.entries(state.countryNationalStates).map(([id, country]) => [id, country && copyCountryNationalState(country)]),
    ),
    world: {
      ...world,
      tiles: world.tiles.map((tile) => ({ ...tile })),
      countries: Object.fromEntries(Object.entries(world.countries).map(([id, country]) => [id, country && { ...country }])),
      provinces: Object.fromEntries(Object.entries(world.provinces).map(([id, province]) => [id, province && { ...province }])),
    },
  }
}

function createEngine(initialState: PrivateState, countryTerritorialStats: GameSnapshot['countryTerritorialStats']) {
  freezeOwnedData(initialState.world)
  freezeOwnedData(initialState.config)
  freezeOwnedData(countryTerritorialStats)

  function snapshotOf(state: PrivateState, previous?: { state: PrivateState; snapshot: GameSnapshot }): GameSnapshot {
    freezeOwnedData(state.countryNationalStates)
    freezeOwnedData(state.governors)
    freezeOwnedData(state.decisionJournal)
    const countryNationalIndicators = previous?.state.countryNationalStates === state.countryNationalStates
      ? previous.snapshot.countryNationalIndicators
      : getAllCountryNationalIndicators(state.countryNationalStates, countryTerritorialStats, state.lastMonthlyClosing)
    freezeOwnedData(countryNationalIndicators)

    if (state.lastMonthlyClosing) freezeOwnedData(state.lastMonthlyClosing)
    const lastMonthlyClosing = previous?.state.lastMonthlyClosing === state.lastMonthlyClosing
      ? previous.snapshot.lastMonthlyClosing
      : state.lastMonthlyClosing && projectMonthlyClosing(state.lastMonthlyClosing, state.countryNationalStates, state.config.balance.fiscal)
    if (lastMonthlyClosing) freezeOwnedData(lastMonthlyClosing)

    return Object.freeze({
      seed: state.seed,
      day: state.day,
      date: Object.freeze(dayToDate(state.day)),
      revision: state.revision,
      selectedPlayerCountryId: state.selectedPlayerCountryId,
      world: state.world,
      countryTerritorialStats,
      countryNationalStates: state.countryNationalStates,
      governors: state.governors,
      decisionJournal: state.decisionJournal,
      countryNationalIndicators,
      lastMonthlyClosing,
    })
  }

  let current = { state: initialState, snapshot: snapshotOf(initialState) }

  function reject(code: CommandErrorCode, message: string): CommandResult {
    return { ok: false, code, message, revision: current.state.revision }
  }

  function accept(
    changes: Pick<PrivateState, 'day'> | Pick<PrivateState, 'selectedPlayerCountryId' | 'governors'> | Pick<PrivateState, 'countryNationalStates' | 'decisionJournal'>,
    daysAdvanced?: number,
  ): CommandResult {
    const { state } = current
    const revision = state.revision + 1
    if (!Number.isSafeInteger(revision)) {
      return reject('revision-limit-exceeded', 'A partida atingiu o limite de revisão.')
    }
    const monthly = 'day' in changes
      ? closeReachedMonths(state.day, changes.day, {
        countryNationalStates: state.countryNationalStates, lastMonthlyClosing: state.lastMonthlyClosing, governors: state.governors,
        decisionJournal: state.decisionJournal,
      }, countryTerritorialStats, state.config.balance)
      : {}
    const nextState = { ...state, ...changes, ...monthly, revision }
    current = { state: nextState, snapshot: snapshotOf(nextState, current) }
    return { ok: true, revision, events: [], ...(daysAdvanced === undefined ? {} : { daysAdvanced }) }
  }

  function chooseCountry(command: object): CommandResult {
    const countryIdProperty = Object.getOwnPropertyDescriptor(command, 'countryId')
    if (!countryIdProperty || !Object.hasOwn(countryIdProperty, 'value')) {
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
    const governors = { ...state.governors }
    delete governors[countryId]
    return accept({ selectedPlayerCountryId: countryId, governors })
  }

  function advanceDays(command: object): CommandResult {
    const daysProperty = Object.getOwnPropertyDescriptor(command, 'days')
    if (!daysProperty || !Object.hasOwn(daysProperty, 'value')) {
      return reject('invalid-command', 'O comando de avanço deve informar a quantidade de dias.')
    }
    const days: unknown = daysProperty.value
    const { maxDaysPerCommand } = calendarConfig
    if (typeof days !== 'number' || !Number.isSafeInteger(days) || days < 1 || days > maxDaysPerCommand) {
      return reject('invalid-days', `Informe um número inteiro de dias entre 1 e ${maxDaysPerCommand}.`)
    }
    const { state } = current
    if (state.selectedPlayerCountryId === null) {
      return reject('country-not-chosen', 'Escolha uma nação antes de avançar o tempo.')
    }
    const nextDay = state.day + days
    if (!Number.isSafeInteger(nextDay) || nextDay > maxGameDay) {
      return reject('day-limit-exceeded', 'O avanço ultrapassa a última data do calendário.')
    }
    return accept({ day: nextDay }, days)
  }

  return {
    dispatch(command: unknown): CommandResult {
      if (typeof command !== 'object' || command === null || Array.isArray(command)) {
        return reject('invalid-command', 'O comando deve ser um objeto com um tipo.')
      }
      const typeProperty = Object.getOwnPropertyDescriptor(command, 'type')
      const type: unknown = typeProperty && Object.hasOwn(typeProperty, 'value') ? typeProperty.value : undefined
      if (typeof type !== 'string') {
        return reject('invalid-command', 'O comando deve informar o tipo como texto.')
      }
      switch (type) {
        case 'choose-country': return chooseCountry(command)
        case 'advance-days': return advanceDays(command)
        case 'economic-action': {
          const { state } = current
          const action = preparePlayerEconomicAction(state, command)
          if (!action.ok) return { ...action, revision: state.revision }
          const { country, countryId, actionId } = action
          const previous = state.countryNationalStates[countryId]
          if (!previous) throw new Error('Estado nacional ausente ao registrar decisão.')
          const decision = recordDecision(countryId, state.day, { kind: 'player' }, actionId, previous, country)
          const { records, latest } = state.decisionJournal
          return accept({
            countryNationalStates: { ...state.countryNationalStates, [countryId]: country },
            decisionJournal: { latest, records: { ...records, [countryId]: appendDecision(records[countryId], decision) } },
          })
        }
        default: return reject('unknown-command', 'Tipo de comando desconhecido.')
      }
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

  const { balance: balanceInput = initialBalanceConfig } = config
  const balance = readBalanceConfig(balanceInput, '$.config.balance')
  if (!balance.ok) {
    return {
      ok: false, stage: 'national', seed: geographic.seed,
      failure: { reason: 'invalid-config', path: balance.path, message: `Parâmetro inicial inválido em ${balance.path}.` },
    }
  }

  if (balance.config.initializationVersion !== nationalInitializationVersion) {
    return {
      ok: false, stage: 'national', seed: geographic.seed,
      failure: {
        reason: 'invalid-config', path: '$.config.balance.initializationVersion',
        message: 'Use a versão de inicialização atual para criar uma nova partida.',
      },
    }
  }

  const { world, terrain, provinceGeneration } = geographic
  const countryTerritorialStats = getAllCountryTerritorialStats(world)
  const national = initializeNationalStates(geographic.seed, countryTerritorialStats, balance.config)
  if (!national.ok) {
    const { reason, countryId, message } = national
    return { ok: false, stage: 'national', seed: geographic.seed, failure: { reason, countryId, message } }
  }

  const initialState: PrivateState = {
    schemaVersion: gameSchemaVersion,
    seed: geographic.seed,
    config: {
      terrain: { width: terrain.width, height: terrain.height, ...terrain.generation.settings },
      provinceSize: { ...provinceGeneration.size },
      balance: copyBalanceConfig(balance.config),
    },
    rngState: createRandom(JSON.stringify(['simulation', 1, geographic.seed])).getState(),
    day: 0,
    revision: 0,
    selectedPlayerCountryId: null,
    world,
    countryNationalStates: national.countries,
    governors: initializeGovernors(geographic.seed, national.countries),
    decisionJournal: { records: {}, latest: {} },
    lastMonthlyClosing: null,
  }
  return { ok: true, engine: createEngine(initialState, countryTerritorialStats) }
}

export function restoreGame(input: unknown): GameRestoreResult {
  const result = validateGameState(input)
  if (!result.ok) return result
  return {
    ok: true,
    engine: createEngine(result.state, result.countryTerritorialStats),
    warnings: result.warnings,
  }
}
