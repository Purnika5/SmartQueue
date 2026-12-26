/** localStorage that never throws (it can be blocked in private windows). */
export function readStore<T>(key: string): T | null {
  try {
    const value = localStorage.getItem(key)
    return value === null ? null : (JSON.parse(value) as T)
  } catch {
    return null
  }
}

export function writeStore(key: string, value: unknown) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Nothing to do: the app works without it.
  }
}
