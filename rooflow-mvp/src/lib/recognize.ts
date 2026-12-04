// Name recognition for spoken brands and materials: exact names and aliases first (also when speech
// recognition splits a word, "ie ko pal"), then fuzzy matching with a small Levenshtein distance.
// Pure functions without dependencies, so they can be tested with `npm run test:recognize`.

export type ListItem = { name: string; aliases: string[] }

export type Recognized = {
  item: ListItem
  /** The words as they were spoken, e.g. "ikopal" */
  from: string
  /** Indexes of the words that were used */
  indices: number[]
  exact: boolean
  distance: number
}

/** Fuzzy matching: at most this many edits ... */
export const MAX_DISTANCE = 2
/** ... and only for spoken words of at least this many letters. */
export const MIN_WORD_LENGTH = 3
/** Names shorter than this are only matched exactly (or by alias): "app", "iko", "epdm". */
const MIN_FUZZY_TARGET = 5

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = current
  }
  return previous[b.length]
}

/** Lowercase letters and digits only, so "ie ko-pal" and "iekopal" compare equal. */
export const compactText = (text: string) => text.toLowerCase().replace(/[^\p{L}\d]/gu, '')

export function recognizeItem(words: string[], items: ListItem[], skip: Set<number> = new Set()): Recognized | null {
  const keys = items
    .filter((item) => item.name !== 'Anders')
    .flatMap((item) => {
      const names = [item.name, ...item.aliases]
      if (/\sbitumen$/i.test(item.name)) names.push(item.name.replace(/\s*bitumen$/i, ''))
      return names.map((name) => ({ item, key: compactText(name) })).filter((entry) => entry.key.length > 0)
    })
  const free = (start: number, length: number) => {
    for (let i = start; i < start + length; i++) if (skip.has(i)) return false
    return true
  }
  const span = (start: number, length: number) => words.slice(start, start + length)

  // 1. Exact names and aliases, the longest word groups first ("iko pal" before "iko")
  for (let length = 4; length >= 1; length--) {
    for (let start = 0; start + length <= words.length; start++) {
      if (!free(start, length)) continue
      const text = compactText(span(start, length).join(''))
      const hit = keys.find((entry) => entry.key === text)
      if (hit) return { item: hit.item, from: span(start, length).join(' '), indices: Array.from({ length }, (_, i) => start + i), exact: true, distance: 0 }
    }
  }

  // 2. Fuzzy: one word or two words written together
  let best: Recognized | null = null
  for (const length of [1, 2]) {
    for (let start = 0; start + length <= words.length; start++) {
      if (!free(start, length)) continue
      const parts = span(start, length)
      if (parts.some((word) => compactText(word).length < MIN_WORD_LENGTH)) continue
      const text = compactText(parts.join(''))
      for (const { item, key } of keys) {
        if (key.length < MIN_FUZZY_TARGET) continue
        const distance = levenshtein(text, key)
        // Also at most a third of the name, so short names do not match everything
        if (distance === 0 || distance > Math.min(MAX_DISTANCE, Math.floor(key.length / 3))) continue
        if (!best || distance < best.distance || (distance === best.distance && length > best.indices.length)) {
          best = { item, from: parts.join(' '), indices: Array.from({ length }, (_, i) => start + i), exact: false, distance }
        }
      }
    }
  }
  return best
}
