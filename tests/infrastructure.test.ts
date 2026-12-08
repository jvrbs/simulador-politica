import process from 'node:process'
import { expect, it } from 'vitest'

it('executa o teste em Node.js sem DOM', () => {
  expect(process.release.name).toBe('node')
  expect('document' in globalThis).toBe(false)
})
