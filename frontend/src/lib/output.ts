// The backend writes each web search into the output stream as its own line.
const SEARCH_LINE = /🔍 Searching(?:: "(.*?)"|…)\n\n/g

export function splitOutput(raw = ''): { searches: string[]; text: string } {
  const searches = [...raw.matchAll(SEARCH_LINE)].map((match) => match[1]).filter(Boolean)
  return { searches, text: raw.replace(SEARCH_LINE, '').trim() }
}

// Half-written markdown reads as noise, so live previews drop the symbols.
export function stripMarkdown(text: string): string {
  return text
    .replace(/^#{1,6} +/gm, '')
    .replace(/^[ |:-]*-{3}[ |:-]*$/gm, '')
    .replace(/\*\*|`/g, '')
    .replace(/ *\| */g, '  ')
    .replace(/^ +| +$/gm, '')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

export function formatCost(cost: number): string {
  if (cost === 0) return '$0'
  if (cost < 0.01) return 'Less than 1¢'
  return `$${cost.toFixed(2)}`
}

export function formatDuration(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds} sec`
  return `${Math.floor(seconds / 60)} min ${seconds % 60} sec`
}
