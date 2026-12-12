import { restoreGame } from '../../engine/core/game.ts'
import type { GameRestoreResult } from '../../engine/core/game.ts'
import { validateGameState } from '../../engine/core/gameStateValidation.ts'
import type { GameStateFailure } from '../../engine/core/gameStateValidation.ts'
import type { GameState } from '../../engine/model/game.ts'
import { findInvalidRecordPath, getOwnDataField, isNonNegativeInteger, isPlainRecord } from '../../engine/model/jsonData.ts'
import { engineVersion, generatorVersion, rulesVersion } from '../../engine/version.ts'
import type { WorldValidationIssue } from '../../engine/world/validateWorld.ts'

export const saveFormatVersion = 1
export const saveNameMaxLength = 100

export interface SaveMetadata {
  readonly id: string
  readonly name: string
  readonly createdAt: string
  readonly updatedAt: string
}

export interface SaveEnvelope extends SaveMetadata {
  readonly saveFormatVersion: typeof saveFormatVersion
  readonly engineVersion: string
  readonly generatorVersion: string
  readonly rulesVersion: string
  readonly state: GameState
}

type InvalidEnvelope = {
  readonly ok: false
  readonly code: 'invalid-envelope'
  readonly path: string
  readonly message: string
}

type IncompatibleEnvelope = {
  readonly ok: false
  readonly code: 'incompatible-save-format' | 'incompatible-engine-version'
    | 'incompatible-generator-version' | 'incompatible-rules-version'
  readonly path: string
  readonly message: string
  readonly expected: string | number
  readonly actual: string | number
}

type EnvelopeFailure = InvalidEnvelope | IncompatibleEnvelope
export type SaveFailure = EnvelopeFailure | GameStateFailure

export type SaveEnvelopeResult =
  | { readonly ok: true; readonly envelope: SaveEnvelope; readonly warnings: readonly WorldValidationIssue[] }
  | SaveFailure

export type SaveRestoreResult = Extract<GameRestoreResult, { ok: true }> | SaveFailure

const metadataFields = ['id', 'name', 'createdAt', 'updatedAt'] as const
const versionFields = [
  { field: 'engineVersion', expected: engineVersion, code: 'incompatible-engine-version', label: 'do motor' },
  { field: 'generatorVersion', expected: generatorVersion, code: 'incompatible-generator-version', label: 'do gerador' },
  { field: 'rulesVersion', expected: rulesVersion, code: 'incompatible-rules-version', label: 'das regras' },
] as const
const envelopeFields = [...metadataFields, 'saveFormatVersion', ...versionFields.map(({ field }) => field), 'state']

function invalidEnvelope(path: string, message: string): InvalidEnvelope {
  return { ok: false, code: 'invalid-envelope', path, message }
}

function isUtcTimestamp(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString() === value
}

function readMetadata(input: Record<string, unknown>): { ok: true; metadata: SaveMetadata } | InvalidEnvelope {
  const { id, name, createdAt, updatedAt } = input
  if (typeof id !== 'string' || id.length < 1 || id.length > 64 || /[^a-zA-Z0-9_-]/.test(id)) {
    return invalidEnvelope('$.id', 'O ID deve ter de 1 a 64 letras ASCII, dígitos, hífens ou sublinhados.')
  }
  if (typeof name !== 'string' || name.trim().length === 0 || name.length > saveNameMaxLength) {
    return invalidEnvelope('$.name', `O nome deve conter texto e ter no máximo ${saveNameMaxLength} unidades UTF-16.`)
  }
  if (!isUtcTimestamp(createdAt)) return invalidEnvelope('$.createdAt', 'Informe a criação em data ISO UTC com milissegundos.')
  if (!isUtcTimestamp(updatedAt)) return invalidEnvelope('$.updatedAt', 'Informe a atualização em data ISO UTC com milissegundos.')
  if (updatedAt < createdAt) return invalidEnvelope('$.updatedAt', 'A atualização não pode preceder a criação.')
  return { ok: true, metadata: { id, name, createdAt, updatedAt } }
}

function readHeader(input: unknown): { ok: true; metadata: SaveMetadata; state: unknown } | EnvelopeFailure {
  if (!isPlainRecord(input)) return invalidEnvelope('$', 'O envelope deve ser um objeto de dados.')
  const formatVersion = getOwnDataField(input, 'saveFormatVersion')
  if (!isNonNegativeInteger(formatVersion)) return invalidEnvelope('$.saveFormatVersion', 'Versão do formato inválida.')
  if (formatVersion !== saveFormatVersion) {
    return {
      ok: false, code: 'incompatible-save-format', path: '$.saveFormatVersion',
      message: 'O formato de salvamento é incompatível.', expected: saveFormatVersion, actual: formatVersion,
    }
  }
  const path = findInvalidRecordPath(input, envelopeFields, '$')
  if (path !== null) return invalidEnvelope(path, 'Campo ausente ou fora do formato de salvamento.')

  for (const { field, expected, code, label } of versionFields) {
    const actual = input[field]
    const path = `$.${field}`
    if (typeof actual !== 'string' || actual.length === 0) return invalidEnvelope(path, `Versão ${label} inválida.`)
    if (actual !== expected) return { ok: false, code, path, message: `Versão ${label} incompatível.`, expected, actual }
  }
  const metadata = readMetadata(input)
  return metadata.ok ? { ...metadata, state: input.state } : metadata
}

function stateFailure(failure: GameStateFailure): GameStateFailure {
  return { ...failure, path: `$.state${failure.path.slice(1)}` }
}

function prepareEnvelope(metadata: SaveMetadata, state: unknown): SaveEnvelopeResult {
  const result = validateGameState(state)
  if (!result.ok) return stateFailure(result)
  return {
    ok: true,
    envelope: { ...metadata, saveFormatVersion, engineVersion, generatorVersion, rulesVersion, state: result.state },
    warnings: result.warnings,
  }
}

export function createSaveEnvelope(state: GameState, metadata: SaveMetadata): SaveEnvelopeResult {
  const path = findInvalidRecordPath(metadata, metadataFields, '$')
  if (path !== null || !isPlainRecord(metadata)) return invalidEnvelope(path ?? '$', 'Campos de metadados inválidos.')
  const result = readMetadata(metadata)
  return result.ok ? prepareEnvelope(result.metadata, state) : result
}

export function validateSaveEnvelope(input: unknown): SaveEnvelopeResult {
  const header = readHeader(input)
  return header.ok ? prepareEnvelope(header.metadata, header.state) : header
}

export function restoreSave(input: unknown): SaveRestoreResult {
  const header = readHeader(input)
  if (!header.ok) return header
  const result = restoreGame(header.state)
  return result.ok ? result : stateFailure(result)
}
