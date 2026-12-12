import type { SaveStorageError, SaveStorageErrorCode } from '../../application/ports/saveRepository.ts'

const messages: Record<SaveStorageErrorCode, string> = {
  'storage-unavailable': 'O IndexedDB está indisponível neste ambiente.',
  'storage-denied': 'O navegador negou acesso ao armazenamento de partidas.',
  'repository-closed': 'O repositório de partidas foi encerrado.',
  'connection-closed': 'A conexão com o banco de partidas foi encerrada.',
  'open-failed': 'Não foi possível abrir o banco de partidas.',
  'open-blocked': 'Outra conexão está bloqueando a abertura do banco de partidas.',
  'open-timeout': 'O banco de partidas não respondeu dentro do prazo de abertura.',
  'database-version': 'A versão estrutural do banco é incompatível.',
  'database-schema': 'A estrutura da coleção de partidas é incompatível.',
  'invalid-key': 'A chave do registro é inválida.',
  'quota-exceeded': 'O navegador atingiu a cota de armazenamento.',
  'clone-failed': 'O navegador não conseguiu copiar os dados do registro.',
  'transaction-aborted': 'A transação de armazenamento foi abortada.',
  'transaction-failed': 'A transação de armazenamento falhou.',
}

export function storageError(code: SaveStorageErrorCode, cause?: unknown): SaveStorageError {
  return Object.assign(new Error(messages[code], { cause }), { name: 'SaveStorageError', code })
}

export function indexedDbError(cause: unknown, fallback: SaveStorageErrorCode): SaveStorageError {
  const name = cause && typeof cause === 'object' && 'name' in cause ? cause.name : null
  switch (name) {
    case 'SecurityError':
    case 'NotAllowedError': return storageError('storage-denied', cause)
    case 'VersionError': return storageError('database-version', cause)
    case 'InvalidStateError': return storageError('connection-closed', cause)
    case 'DataError': return storageError('invalid-key', cause)
    case 'QuotaExceededError': return storageError('quota-exceeded', cause)
    case 'DataCloneError': return storageError('clone-failed', cause)
    case 'AbortError': return storageError('transaction-aborted', cause)
    default: return storageError(fallback, cause)
  }
}
