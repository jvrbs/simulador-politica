import type { Terrain } from '../model/world.ts'

// Unidades potenciais naturais por hexágono e mês, antes da produtividade.
export const foodPotentialPerTile = Object.freeze({ field: 10, forest: 0, mountain: 0, desert: 0, sea: 0 } satisfies Record<Terrain, number>)
export const materialPotentialPerTile = Object.freeze({ field: 0, forest: 8, mountain: 12, desert: 0, sea: 0 } satisfies Record<Terrain, number>)
