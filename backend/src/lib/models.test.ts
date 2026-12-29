import { describe, it, expect } from 'vitest'
import { appendReasoning, outputOptions, ALLOWED_MODELS, type ReasoningDetail } from './models.js'

describe('outputOptions', () => {
  it('uses the OpenAI field names for OpenAI models', () => {
    expect(outputOptions('openai/gpt-6-luna', 100)).toEqual({ max_completion_tokens: 100, reasoning_effort: 'none' })
  })

  it('uses the OpenRouter field names for everything else', () => {
    expect(outputOptions('anthropic/claude-sonnet-5.6', 100)).toEqual({ max_tokens: 100, reasoning: { effort: 'low' } })
  })

  // Chat Completions rejects tool calls from these models with reasoning on.
  it('keeps reasoning off for every OpenAI model', () => {
    for (const model of ALLOWED_MODELS.filter((m) => m.startsWith('openai/'))) {
      expect(outputOptions(model, 1)).toMatchObject({ reasoning_effort: 'none' })
    }
  })
})

describe('appendReasoning', () => {
  const collect = (fragments: ReasoningDetail[]) => {
    const details: ReasoningDetail[] = []
    fragments.forEach((f) => appendReasoning(details, f))
    return details
  }

  it('joins the fragments of one block and keeps its signature', () => {
    expect(collect([
      { type: 'reasoning.text', index: 0, text: 'Let me ' },
      { type: 'reasoning.text', index: 0, text: 'search.' },
      { type: 'reasoning.text', index: 0, signature: 'sig' },
    ])).toEqual([{ type: 'reasoning.text', index: 0, text: 'Let me search.', signature: 'sig' }])
  })

  it('keeps separate blocks apart and in order', () => {
    expect(collect([
      { type: 'reasoning.text', index: 0, text: 'a' },
      { type: 'reasoning.text', index: 1, text: 'b' },
    ])).toHaveLength(2)
  })

  it('never joins encrypted blocks', () => {
    const blocks = [
      { type: 'reasoning.encrypted', index: 0, data: 'x', id: 'call_1' },
      { type: 'reasoning.encrypted', index: 0, data: 'y', id: 'call_2' },
    ]
    expect(collect(blocks)).toEqual(blocks)
  })
})
