import OpenAI from 'openai'
import { ProviderStallError } from './stream.js'

// What the client is told about a failure. The frontend turns each code into
// plain-language help. Raw provider messages stay in our logs, because they can
// name accounts, keys and internal limits.
export type ErrorCode =
  | 'visitor_limit'
  | 'daily_limit'
  | 'invalid_request'
  | 'plan_failed'
  | 'ai_unavailable'
  | 'ai_busy'
  | 'ai_stalled'
  | 'answer_too_long'
  | 'search_failed'
  | 'unexpected'

export class TokenLimitError extends Error {
  constructor() {
    super('The model reached its token limit before writing an answer')
    this.name = 'TokenLimitError'
  }
}

export class SearchError extends Error {
  constructor(cause: unknown) {
    super(`Web search failed: ${cause instanceof Error ? cause.message : String(cause)}`, { cause })
    this.name = 'SearchError'
  }
}

export function classifyError(err: unknown): ErrorCode {
  if (err instanceof ProviderStallError) return 'ai_stalled'
  if (err instanceof TokenLimitError)    return 'answer_too_long'
  if (err instanceof SearchError)        return 'search_failed'
  if (!(err instanceof OpenAI.APIError)) return 'unexpected'

  // OpenAI reports an empty balance as a 429, but waiting won't fix it.
  if (err.code === 'insufficient_quota') return 'ai_unavailable'

  // No status means the connection dropped or timed out.
  const status = err.status as number | undefined
  if (status === undefined || status === 408 || status === 429 || status >= 500) return 'ai_busy'

  // Bad key, no credit, no access, or a retired model: only we can fix these.
  if ([401, 402, 403, 404].includes(status)) return 'ai_unavailable'
  return 'unexpected'
}
