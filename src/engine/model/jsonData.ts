export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0)
}

export function isPlainRecord(input: unknown): input is Record<string, unknown> {
  if (!isRecord(input)) return false
  const proto: unknown = Object.getPrototypeOf(input)
  return proto === Object.prototype || proto === null
}

export function getOwnDataField(input: Record<string, unknown>, field: string): unknown {
  const property = Object.getOwnPropertyDescriptor(input, field)
  return property?.enumerable && Object.hasOwn(property, 'value') ? property.value : undefined
}

export function findInvalidRecordPath(
  input: unknown, fields: readonly string[], path: string,
): string | null {
  if (!isPlainRecord(input)) return path
  for (const key of Reflect.ownKeys(input)) {
    if (typeof key !== 'string') return path
    const property = Object.getOwnPropertyDescriptor(input, key)
    if (!fields.includes(key) || !property?.enumerable || !Object.hasOwn(property, 'value')) return `${path}.${key}`
  }
  for (const field of fields) {
    if (!Object.hasOwn(input, field)) return `${path}.${field}`
  }
  return null
}

export function findInvalidJsonPath(input: unknown): string | null {
  type Visit = { value: unknown; path: string; leave?: boolean }
  const pending: Visit[] = [{ value: input, path: '$' }]
  const active = new WeakSet<object>()
  const checked = new WeakSet<object>()
  while (pending.length > 0) {
    const item = pending.pop()
    if (!item) break
    const { value, path } = item
    if (value === null || typeof value === 'boolean' || typeof value === 'string'
      || (typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0))) continue
    if (typeof value !== 'object' || active.has(value) && !item.leave) return path
    if (item.leave) {
      active.delete(value)
      checked.add(value)
      continue
    }
    if (checked.has(value)) continue
    const proto: unknown = Object.getPrototypeOf(value)
    const keys = Reflect.ownKeys(value)
    if (Array.isArray(value)) {
      if (proto !== Array.prototype || keys.length !== value.length + 1) return path
    } else if (proto !== Object.prototype && proto !== null) {
      return path
    }
    active.add(value)
    pending.push({ value, path, leave: true })
    for (const key of keys) {
      if (Array.isArray(value) && key === 'length') continue
      if (typeof key !== 'string' || (Array.isArray(value) && (!/^\d+$/.test(key) || String(Number(key)) !== key || Number(key) >= value.length))) return path
      const property = Object.getOwnPropertyDescriptor(value, key)
      const child = `${path}.${key}`
      if (!property?.enumerable || !Object.hasOwn(property, 'value')) return child
      pending.push({ value: property.value, path: child })
    }
  }
  return null
}
