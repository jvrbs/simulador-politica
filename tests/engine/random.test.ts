import { expect, it } from 'vitest'
import { createRandom, restoreRandom } from '../../src/engine/random/random.ts'

const uint32Size = 2 ** 32
const zeroState = { algorithm: 'mulberry32', version: 1, state: 0 }

// Vetores obtidos em Python com inteiros de precisão arbitrária e redução módulo 2³².
it.each([
  { state: 0, first: [1144304738, 1416247, 958946056], finalState: 1199730143 },
  { state: 0xffffffff, first: [3850105811, 813802916, 3073704848], finalState: 1199730142 },
])('reproduz o vetor de referência a partir do estado $state', ({ state, first, finalState }) => {
  const rng = restoreRandom({ ...zeroState, state })

  expect(rng.getState()).toEqual({ ...zeroState, state })
  expect(first.map(() => rng.next() * uint32Size)).toEqual(first)
  expect(rng.getState().state).toBe(finalState)
})

it('reproduz o vetor completo da seed de referência', () => {
  const rng = createRandom('aurora')

  expect(rng.getState()).toEqual({ ...zeroState, state: 0x499b6781 })
  const outputs = Array.from({ length: 3 }, () => rng.next() * uint32Size)
  expect(outputs).toEqual([2529040947, 1953362324, 28006838])
})

it.each([
  { seed: '', state: 0x811c9dc5 },
  { seed: ' ', state: 0x250c8f7f },
  { seed: 'Aurora', state: 0x8fb074a1 },
  { seed: ' aurora ', state: 0x6f77c135 },
  { seed: '\u00e9', state: 0x6c0b6c44 },
  { seed: 'e\u0301', state: 0x94195533 },
  { seed: '🌍', state: 0xec2f7e42 },
  { seed: '\ud800', state: 0x0481d51f },
])('preserva as unidades UTF-16 da seed "$seed"', ({ seed, state }) => {
  expect(createRandom(seed).getState().state).toBe(state)
})

it('rejeita seeds que não sejam strings primitivas', () => {
  for (const seed of [undefined, null, 0, true, ['aurora'], { seed: 'aurora' }]) {
    expect(() => Reflect.apply(createRandom, undefined, [seed])).toThrow(TypeError)
  }
})

it('reproduz sequências por seed e mantém o estado de cada instância independente', () => {
  const original = createRandom('aurora')
  const replica = createRandom('aurora')
  const other = createRandom('Aurora')
  const startingState = replica.getState()

  const outputs = Array.from({ length: 10 }, () => original.next())

  expect(replica.getState()).toEqual(startingState)
  expect(Array.from({ length: 10 }, () => replica.next())).toEqual(outputs)
  expect(Array.from({ length: 10 }, () => other.next())).not.toEqual(outputs)
})

it('retoma a sequência mista após serializar e restaurar o estado', () => {
  const original = createRandom('continuação')
  original.next()
  original.nextInt(-10, 10)
  const snapshot: unknown = JSON.parse(JSON.stringify(original.getState()))
  const restored = restoreRandom(snapshot)

  for (let i = 0; i < 20; i += 1) {
    expect(restored.next()).toBe(original.next())
    expect(restored.nextInt(0, 2 ** 31)).toBe(original.nextInt(0, 2 ** 31))
    expect(restored.getState()).toEqual(original.getState())
  }
})

it('exporta cópias e restaura sem compartilhar referências', () => {
  const original = createRandom('cópia')
  const snapshot = original.getState()
  const savedState = snapshot.state
  const restored = restoreRandom(snapshot)

  snapshot.state = (snapshot.state + 1) % uint32Size

  expect(original.getState().state).toBe(savedState)
  expect(restored.getState().state).toBe(savedState)
  original.next()
  expect(restored.getState().state).toBe(savedState)
})

it('inclui os dois extremos de um intervalo negativo', () => {
  const rng = restoreRandom(zeroState)

  expect(rng.nextInt(-2, -1)).toBe(-2)
  expect(rng.nextInt(-2, -1)).toBe(-1)
})

it('suporta a largura máxima junto aos limites dos inteiros seguros', () => {
  const high = Number.MAX_SAFE_INTEGER
  const low = Number.MIN_SAFE_INTEGER

  expect(restoreRandom(zeroState).nextInt(high - uint32Size + 1, high))
    .toBe(high - uint32Size + 1 + 1144304738)
  expect(restoreRandom(zeroState).nextInt(low, low + uint32Size - 1))
    .toBe(low + 1144304738)
})

it('retorna zero em next quando a saída bruta for zero', () => {
  const rng = restoreRandom({ ...zeroState, state: 2463401483 })

  expect(rng.next()).toBe(0)
})

it('rejeita a cauda incompleta antes de aplicar o módulo', () => {
  const rng = restoreRandom({ ...zeroState, state: 1 })
  // A primeira saída, 2693262067, é exatamente o corte. A segunda é 11749833.
  expect(rng.nextInt(0, 2693262066)).toBe(11749833)
  expect(rng.getState().state).toBe(3663131627)
})

it('não consome estado em intervalos unitários', () => {
  const rng = restoreRandom(zeroState)

  expect(rng.nextInt(-7, -7)).toBe(-7)
  expect(rng.nextInt(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)).toBe(Number.MAX_SAFE_INTEGER)
  expect(rng.getState()).toEqual(zeroState)
  expect(rng.next() * uint32Size).toBe(1144304738)
})

it('rejeita limites inválidos sem consumir estado', () => {
  const rng = restoreRandom(zeroState)
  const invalidBounds = [
    [1, 0], [0.5, 2], [0, 2.5], [Number.NaN, 0], [0, Number.NaN],
    [-Infinity, 0], [0, Infinity], [0, uint32Size],
    [Number.MIN_SAFE_INTEGER - 1, 0], [0, Number.MAX_SAFE_INTEGER + 1],
    [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  ] as const

  for (const [min, max] of invalidBounds) {
    expect(() => rng.nextInt(min, max), `[${min}, ${max}]`).toThrow(RangeError)
    expect(rng.getState()).toEqual(zeroState)
  }
  expect(() => Reflect.apply(rng.nextInt, rng, ['0', 1])).toThrow(RangeError)
  expect(rng.next() * uint32Size).toBe(1144304738)
})

it('rejeita estados corrompidos e versões incompatíveis sem coerção', () => {
  for (const state of [-1, -0, uint32Size, 0.5, NaN, Infinity, -Infinity, '0', null, undefined]) {
    expect(() => restoreRandom({ ...zeroState, state })).toThrow(RangeError)
  }
  for (const snapshot of [
    null, [], 0, '0', { state: 0 },
    { ...zeroState, algorithm: 'outro' },
    { ...zeroState, version: 2 },
    { ...zeroState, version: '1' },
    Object.create(zeroState),
  ]) {
    expect(() => restoreRandom(snapshot)).toThrow(TypeError)
  }
  expect(() => restoreRandom({ algorithm: 'mulberry32', version: 1 })).toThrow(RangeError)
})

it('reproduz e verifica 100.000 valores de cada operação com 100 seeds fixas', () => {
  const floatCounts = Array.from({ length: 10 }, () => 0)
  const intCounts = Array.from({ length: 10 }, () => 0)

  for (let i = 0; i < 100; i += 1) {
    const seed = `lote-${i}`
    const floats = createRandom(seed)
    const ints = createRandom(seed)
    const floatReplay = createRandom(seed)
    const intReplay = createRandom(seed)

    for (let draw = 0; draw < 1000; draw += 1) {
      const fraction = floats.next()
      if (!Number.isFinite(fraction) || fraction < 0 || fraction >= 1 || fraction !== floatReplay.next()) {
        throw new Error(`next() inválido ou divergente em ${seed}, sorteio ${draw}: ${fraction}`)
      }
      floatCounts[Math.floor(fraction * 10)] += 1

      const integer = ints.nextInt(-4, 5)
      if (!Number.isInteger(integer) || integer < -4 || integer > 5 || integer !== intReplay.nextInt(-4, 5)) {
        throw new Error(`nextInt() inválido ou divergente em ${seed}, sorteio ${draw}: ${integer}`)
      }
      intCounts[integer + 4] += 1
    }
  }

  // Sob uniformidade ideal, cada classe tem média 10.000 e desvio-padrão ~95.
  // Uma tolerância de 500 detecta regressões grosseiras com margem de mais de 5 desvios.
  for (const count of [...floatCounts, ...intCounts]) {
    expect(Math.abs(count - 10000)).toBeLessThanOrEqual(500)
  }
})
