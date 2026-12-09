const algorithm = 'mulberry32'
const version = 1
const uint32Size = 2 ** 32

export interface RandomState {
  algorithm: typeof algorithm
  version: typeof version
  state: number
}

export type Random = ReturnType<typeof createFromState>

export function createRandom(seed: string): Random {
  if (typeof seed !== 'string') {
    throw new TypeError('A seed deve ser uma string.')
  }

  // Variante FNV-1a que incorpora cada unidade UTF-16 inteira.
  let hash = 0x811c9dc5
  for (let index = 0; index < seed.length; index += 1) {
    hash = Math.imul(hash ^ seed.charCodeAt(index), 0x01000193) >>> 0
  }
  return createFromState(hash)
}

export function restoreRandom(snapshot: unknown): Random {
  if (typeof snapshot !== 'object' || snapshot === null || Array.isArray(snapshot)) {
    throw new TypeError('O estado do PRNG deve ser um objeto.')
  }

  const storedAlgorithm: unknown = Object.getOwnPropertyDescriptor(snapshot, 'algorithm')?.value
  const storedVersion: unknown = Object.getOwnPropertyDescriptor(snapshot, 'version')?.value
  if (storedAlgorithm !== algorithm || storedVersion !== version) {
    throw new TypeError('Algoritmo ou versão do PRNG incompatível.')
  }

  const state: unknown = Object.getOwnPropertyDescriptor(snapshot, 'state')?.value
  if (typeof state !== 'number' || !Number.isInteger(state)
      || state < 0 || state >= uint32Size || Object.is(state, -0)) {
    throw new RangeError('O estado do PRNG deve ser um inteiro sem sinal de 32 bits.')
  }
  return createFromState(state)
}

function createFromState(initialState: number) {
  let state = initialState

  function nextUint32(): number {
    // Só o contador é persistido. A mistura de bits produz a saída de cada passo.
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return (mixed ^ (mixed >>> 14)) >>> 0
  }

  return {
    next() {
      return nextUint32() / uint32Size
    },
    nextInt(min: number, max: number) {
      if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
        throw new RangeError('Use limites inteiros seguros em ordem crescente.')
      }

      const size = max - min + 1
      if (size > uint32Size) {
        throw new RangeError('O intervalo deve conter no máximo 2³² inteiros.')
      }
      if (size === 1) return min

      // O domínio aceito contém um número inteiro de blocos de tamanho `size`.
      const cutoff = uint32Size - (uint32Size % size)
      let value = nextUint32()
      while (value >= cutoff) {
        value = nextUint32()
      }
      return min + (value % size)
    },
    getState(): RandomState {
      return { algorithm, version, state }
    },
  }
}
