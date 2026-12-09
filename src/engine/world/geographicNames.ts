import { nameRules } from '../config/identity.ts'
import type { Random } from '../random/random.ts'

export const normalizeGeographicName = (name: string) => name.normalize('NFC').toLowerCase()
export const geographicFallbackCapacity = nameRules.fallbackSyllables.length ** nameRules.fallbackDigits

function fallbackName(ordinal: number): string {
  if (!Number.isSafeInteger(ordinal) || ordinal < 0 || ordinal >= geographicFallbackCapacity) {
    throw new RangeError('Ordinal sem nome geográfico de reserva.')
  }
  const syllables = nameRules.fallbackSyllables
  let digits = ''
  let value = ordinal
  do {
    digits = syllables[value % syllables.length] + digits
    value = Math.floor(value / syllables.length)
  } while (value > 0)
  return nameRules.fallbackPrefix + digits
}

export function pickGeographicName(
  starts: readonly string[], random: Pick<Random, 'nextInt'>, used: Set<string>, ordinal: number,
) {
  const { syllables, endings, maxAttempts } = nameRules
  for (let collisions = 0; collisions < maxAttempts; collisions += 1) {
    const name = (starts[random.nextInt(0, starts.length - 1)]
      + syllables[random.nextInt(0, syllables.length - 1)]
      + endings[random.nextInt(0, endings.length - 1)]).normalize('NFC')
    const key = normalizeGeographicName(name)
    if (used.has(key)) continue
    used.add(key)
    return { name, collisions, fallback: false }
  }

  // O prefixo reservado e o ordinal único separam a reserva dos nomes sorteados.
  const name = fallbackName(ordinal)
  const key = normalizeGeographicName(name)
  if (used.has(key)) throw new Error('Ordinal geográfico de reserva repetido.')
  used.add(key)
  return { name, collisions: maxAttempts, fallback: true }
}
