import { expect, it } from 'vitest'
import { engineVersion } from '../../src/engine/version.ts'

it('expõe a versão inicial do motor como uma string serializável', () => {
  expect(engineVersion).toBe('0.0.0')
})
