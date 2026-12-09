import { countryColorRules } from '../config/identity.ts'
import type { CountryId } from '../model/world.ts'
import type { Random } from '../random/random.ts'

type Rgb = readonly [red: number, green: number, blue: number]

function rgbFromHex(hex: string): Rgb {
  return [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)]
}

function rgbDistanceSquared(a: Rgb, b: Rgb): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
}

function overflowColor(ordinal: number, offset: number): string {
  const { overflowChannelLevels: levels, overflowChannelMinimums, overflowStep } = countryColorRules
  const capacity = levels ** 3
  const value = (ordinal * overflowStep + offset) % capacity
  return '#' + overflowChannelMinimums.map((minimum, channel) =>
    (minimum + Math.floor(value / levels ** channel) % levels).toString(16).padStart(2, '0').toUpperCase(),
  ).join('')
}

export function assignCountryColors(graph: ReadonlyMap<CountryId, ReadonlySet<CountryId>>, random: Random) {
  const { palette, seaReference, overflowChannelLevels } = countryColorRules
  const sea = rgbFromHex(seaReference)
  const rotation = random.nextInt(0, palette.length - 1)
  const available = [...palette.slice(rotation), ...palette.slice(0, rotation)]
  const ids = [...graph.keys()].sort((a, b) =>
    (graph.get(b)?.size ?? 0) - (graph.get(a)?.size ?? 0) || (a < b ? -1 : Number(a > b)))
  const colors = new Map<CountryId, { hex: string; rgb: Rgb }>()
  const used = new Set(available)
  const capacity = overflowChannelLevels ** 3
  const offset = random.nextInt(0, capacity - 1)
  let overflowIndex = 0
  let overflowCountries = 0

  for (const id of ids) {
    if (available.length === 0) {
      while (available.length < palette.length && overflowIndex < capacity) {
        const hex = overflowColor(overflowIndex, offset)
        overflowIndex += 1
        if (used.has(hex)) continue
        used.add(hex)
        available.push(hex)
      }
    }
    const adjacentColors = (Array.from(graph.get(id) ?? [])).flatMap((neighbor) => {
      const assigned = colors.get(neighbor)
      return assigned ? [assigned.rgb] : []
    })
    let bestIndex = 0
    let bestScore = -1
    for (const [index, hex] of available.entries()) {
      const rgb = rgbFromHex(hex)
      let score = rgbDistanceSquared(rgb, sea)
      for (const neighbor of adjacentColors) score = Math.min(score, rgbDistanceSquared(rgb, neighbor))
      if (score <= bestScore) continue
      bestIndex = index
      bestScore = score
    }
    const [hex] = available.splice(bestIndex, 1)
    if (!hex) throw new Error('Paleta nacional esgotada.')
    if (overflowIndex > 0) overflowCountries += 1
    colors.set(id, { hex, rgb: rgbFromHex(hex) })
  }
  return { colors, overflowCountries }
}
