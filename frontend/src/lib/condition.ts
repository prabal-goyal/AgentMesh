// Decision steps are stored as "contains:word" or "not-contains:word", the
// format the backend evaluates. The UI edits the two halves separately.
export interface Condition {
  mustContain: boolean
  word:        string
}

const NOT_CONTAINS = 'not-contains:'
const CONTAINS     = 'contains:'

export function parseCondition(raw = ''): Condition {
  if (raw.startsWith(NOT_CONTAINS)) return { mustContain: false, word: raw.slice(NOT_CONTAINS.length) }
  if (raw.startsWith(CONTAINS))     return { mustContain: true,  word: raw.slice(CONTAINS.length) }
  return { mustContain: true, word: '' }
}

export function formatCondition({ mustContain, word }: Condition): string {
  return `${mustContain ? CONTAINS : NOT_CONTAINS}${word}`
}

export function describeCondition(raw?: string): string {
  const { mustContain, word } = parseCondition(raw)
  if (!word.trim()) return 'No rule set yet'
  return `Does the text ${mustContain ? 'mention' : 'leave out'} “${word.trim()}”?`
}
