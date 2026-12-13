import { copyDecisionJournal } from '../model/decisionJournal.ts'
import type { DecisionJournal } from '../model/decisionJournal.ts'
import { invalidDecisionJournalPath } from './decisionJournalValidation.ts'
import { invalidGovernorsPath } from '../ai/governors.ts'
import { readBalanceConfig } from '../config/balance.ts'
import { calendarConfig } from '../config/calendar.ts'
import { landTerrains } from '../config/terrain.ts'
import { copyGameConfig, gameSchemaVersion } from '../model/game.ts'
import type { GameState } from '../model/game.ts'
import { copyGovernors } from '../model/governor.ts'
import type { Governors } from '../model/governor.ts'
import { findInvalidJsonPath, findInvalidRecordPath, getOwnDataField, isNonNegativeInteger, isPlainRecord } from '../model/jsonData.ts'
import { isCountryId } from '../model/world.ts'
import { restoreRandom } from '../random/random.ts'
import type { RandomState } from '../random/random.ts'
import type { AllCountryTerritorialStats } from '../selectors/countryTerritorialStats.ts'
import { isValidProvinceSize, isValidTerrainConfig, readValidatedWorld } from '../world/validateWorld.ts'
import type { WorldValidationIssue } from '../world/validateWorld.ts'
import { completedEconomicMonths, maxGameDay } from './calendar.ts'
import { readMonthlyClosing } from './monthlyClosingValidation.ts'
import { readNationalStates } from './nationalStateValidation.ts'

const stateFields = ['schemaVersion', 'seed', 'config', 'rngState', 'day', 'revision', 'selectedPlayerCountryId', 'world', 'countryNationalStates', 'governors', 'decisionJournal', 'lastMonthlyClosing'] as const
const configFields = ['terrain', 'provinceSize', 'balance'] as const
const terrainFields = [
  'width', 'height', 'countryCount', 'water', 'landTilesPerCountry', 'fieldTilesPerCountry', 'landTargets',
  'biomeTolerance', 'maxAttempts',
] as const
const waterFields = ['min', 'target', 'max'] as const
const provinceSizeFields = ['min', 'max'] as const
const randomFields = ['algorithm', 'version', 'state'] as const

export type GameStateFailure =
  | {
    readonly ok: false
    readonly code: 'invalid-state'
    readonly path: string
    readonly message: string
    readonly issues?: readonly WorldValidationIssue[]
    readonly warnings?: readonly WorldValidationIssue[]
  }
  | {
    readonly ok: false
    readonly code: 'incompatible-state-schema'
    readonly path: string
    readonly message: string
    readonly expected: typeof gameSchemaVersion
    readonly actual: number
  }

export type GameStateValidationResult =
  | {
    readonly ok: true
    readonly state: GameState
    readonly countryTerritorialStats: AllCountryTerritorialStats
    readonly warnings: readonly WorldValidationIssue[]
  }
  | GameStateFailure

function invalid(path: string, message: string): Extract<GameStateFailure, { code: 'invalid-state' }> {
  return { ok: false, code: 'invalid-state', path, message }
}

function invalidTerrainPath(terrain: unknown): string | null {
  const shape = findInvalidRecordPath(terrain, terrainFields, '$.config.terrain')
  if (shape !== null || !isPlainRecord(terrain)) return shape ?? '$.config.terrain'
  return findInvalidRecordPath(terrain.water, waterFields, '$.config.terrain.water')
    ?? findInvalidRecordPath(terrain.landTargets, landTerrains, '$.config.terrain.landTargets')
}

export function validateGameState(input: unknown): GameStateValidationResult {
  if (!isPlainRecord(input)) return invalid('$', 'O estado deve ser um objeto de dados.')

  const schemaVersion = getOwnDataField(input, 'schemaVersion')
  if (!isNonNegativeInteger(schemaVersion)) return invalid('$.schemaVersion', 'A versão do schema deve ser um inteiro não negativo.')
  if (schemaVersion !== gameSchemaVersion) {
    return {
      ok: false, code: 'incompatible-state-schema', path: '$.schemaVersion',
      message: 'O schema do estado é incompatível com o motor atual.', expected: gameSchemaVersion, actual: schemaVersion,
    }
  }
  const statePath = findInvalidRecordPath(input, stateFields, '$')
  if (statePath !== null) return invalid(statePath, 'O estado deve conter os campos do schema da partida.')

  const { seed, config, day, revision, selectedPlayerCountryId, world } = input
  if (typeof seed !== 'string') return invalid('$.seed', 'A seed deve ser um texto.')
  if (!isNonNegativeInteger(day) || day > maxGameDay) return invalid('$.day', 'Dia lógico fora do horizonte da partida.')
  if (!isNonNegativeInteger(revision)) return invalid('$.revision', 'A revisão deve ser um inteiro seguro não negativo.')
  if (selectedPlayerCountryId !== null && !isCountryId(selectedPlayerCountryId)) {
    return invalid('$.selectedPlayerCountryId', 'Identificador da nação escolhida inválido.')
  }

  if (selectedPlayerCountryId === null) {
    if (day !== 0) return invalid('$.day', 'O dia deve ser zero antes da escolha da nação.')
    if (revision !== 0) return invalid('$.revision', 'A revisão deve ser zero antes da escolha da nação.')
  } else if (revision < 1 + Math.ceil(day / calendarConfig.maxDaysPerCommand)) {
    return invalid('$.revision', 'A revisão é menor que o mínimo exigido pelos dias avançados.')
  }

  const configPath = findInvalidRecordPath(config, configFields, '$.config')
  if (configPath !== null || !isPlainRecord(config)) return invalid(configPath ?? '$.config', 'Campos de configuração inválidos.')
  const { terrain, provinceSize } = config
  const parameterPath = invalidTerrainPath(terrain)
    ?? findInvalidRecordPath(provinceSize, provinceSizeFields, '$.config.provinceSize')
  if (parameterPath !== null) return invalid(parameterPath, 'Campo ausente ou fora da configuração da partida.')
  const jsonPath = findInvalidJsonPath(config)
  if (jsonPath !== null) return invalid(`$.config${jsonPath.slice(1)}`, 'Parâmetro sem representação JSON estável.')
  if (!isValidTerrainConfig(terrain)) return invalid('$.config.terrain', 'Configuração de terreno inválida.')
  if (!isValidProvinceSize(provinceSize)) return invalid('$.config.provinceSize', 'Limites de tamanho provincial inválidos.')

  const balance = readBalanceConfig(config.balance, '$.config.balance')
  if (!balance.ok) return invalid(balance.path, 'Parâmetro de inicialização nacional inválido.')

  const randomPath = findInvalidRecordPath(input.rngState, randomFields, '$.rngState')
  if (randomPath !== null) return invalid(randomPath, 'Campos do estado do PRNG inválidos.')
  let rngState: RandomState
  try {
    rngState = restoreRandom(input.rngState).getState()
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) return invalid('$.rngState', error.message)
    throw error
  }

  const geographic = readValidatedWorld(world, terrain, provinceSize, true)
  if (!geographic.ok) {
    const path = geographic.errors[0]?.path
    const worldPath = path?.startsWith('$') ? `$.world${path.slice(1)}` : '$.world'
    return {
      ...invalid(worldPath, 'A geografia é incompatível com o estado da partida.'),
      issues: geographic.errors, warnings: geographic.warnings,
    }
  }
  if (selectedPlayerCountryId !== null && !Object.hasOwn(geographic.world.countries, selectedPlayerCountryId)) {
    return invalid('$.selectedPlayerCountryId', 'A nação escolhida não existe na geografia fornecida.')
  }

  const completed = completedEconomicMonths(day)
  const national = readNationalStates(
    input.countryNationalStates, geographic.world.countries, selectedPlayerCountryId, completed, '$.countryNationalStates',
  )
  if (!national.ok) return invalid(national.path, 'Estado nacional inválido ou incompatível com os países do mundo.')

  if (selectedPlayerCountryId !== null) {
    const actions = national.countries[selectedPlayerCountryId]?.economicPolicy.actions
    if (!actions) return invalid('$.countryNationalStates', 'Faltam as decisões econômicas da nação escolhida.')
    const economicRevisions = Object.values(actions).reduce((sum, { acceptedCount }) => sum + acceptedCount, 0)
    const advanceRevisions = revision - 1 - economicRevisions
    if (advanceRevisions < Math.ceil(day / calendarConfig.maxDaysPerCommand) || advanceRevisions > day) {
      return invalid('$.revision', 'A revisão é incompatível com as decisões econômicas e os dias avançados.')
    }
  }

  const governorCountries = Object.keys(geographic.world.countries).filter(isCountryId).filter((id) => id !== selectedPlayerCountryId)
  const governorPath = invalidGovernorsPath(input.governors, governorCountries, completed)
  if (governorPath !== null) return invalid(governorPath, 'Perfil ou cursor de governante inválido.')

  const monthly = readMonthlyClosing(input.lastMonthlyClosing, day, national.countries, geographic.countryTerritorialStats, balance.config)
  if (!monthly.ok) return invalid(monthly.path, 'Fechamento mensal incompatível com o calendário ou a contabilidade da partida.')

  const journalPath = invalidDecisionJournalPath(input.decisionJournal, national.countries, selectedPlayerCountryId, day)
  if (journalPath !== null) return invalid(journalPath, 'Histórico econômico incompatível com a partida.')

  return {
    ok: true,
    state: {
      schemaVersion, seed, config: copyGameConfig({ terrain, provinceSize, balance: balance.config }), rngState, day, revision,
      selectedPlayerCountryId, world: geographic.world, countryNationalStates: national.countries,
      governors: copyGovernors(input.governors as Governors), decisionJournal: copyDecisionJournal(input.decisionJournal as DecisionJournal),
      lastMonthlyClosing: monthly.closing,
    },
    countryTerritorialStats: geographic.countryTerritorialStats,
    warnings: geographic.warnings,
  }
}
