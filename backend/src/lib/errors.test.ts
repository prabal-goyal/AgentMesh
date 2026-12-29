import { describe, it, expect } from 'vitest'
import OpenAI from 'openai'
import { classifyError, SearchError, TokenLimitError } from './errors.js'
import { ProviderStallError } from './stream.js'

const apiError = (status: number | undefined, code?: string) =>
  new OpenAI.APIError(status as never, { message: 'secret detail', code }, 'secret detail', new Headers() as never)

describe('classifyError', () => {
  it.each([
    ['a stalled stream', new ProviderStallError(20_000, 'mid-stream'), 'ai_stalled'],
    ['a truncated answer', new TokenLimitError(), 'answer_too_long'],
    ['a failed search', new SearchError(new Error('x')), 'search_failed'],
    ['a rejected key', apiError(401), 'ai_unavailable'],
    ['no credit left', apiError(402), 'ai_unavailable'],
    ['a retired model', apiError(404), 'ai_unavailable'],
    ['an empty OpenAI balance', apiError(429, 'insufficient_quota'), 'ai_unavailable'],
    ['rate limiting', apiError(429), 'ai_busy'],
    ['a provider outage', apiError(503), 'ai_busy'],
    ['a dropped connection', apiError(undefined), 'ai_busy'],
    ['anything else', new Error('x'), 'unexpected'],
  ])('maps %s', (_name, err, code) => {
    expect(classifyError(err)).toBe(code)
  })
})
