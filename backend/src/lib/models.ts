export interface ModelConfig {
  input:  number  // USD per 1 million tokens
  output: number
  effort: 'none' | 'minimal' | 'low'
}

// Prices from openrouter.ai/api/v1/models, checked 2026-12-29.
//
// This table doubles as the model allowlist: a model we can't price is a model
// we won't run. That stops a caller from POSTing an arbitrary (expensive) model
// name and having it billed to our keys at a reported $0.
//
// effort is the least reasoning each model accepts, since steps here are short.
// OpenAI models must stay at 'none': Chat Completions refuses tool calls from
// them otherwise, and research nodes need tools. That also rules out models
// that can't turn reasoning off, such as gpt-6.1-sol and gpt-6.2-sol.
export const MODELS: Record<string, ModelConfig> = {
  'google/gemini-3.5-flash-lite': { input: 0.30, output: 2.50,  effort: 'minimal' },
  'anthropic/claude-haiku-5.5':   { input: 0.10, output: 0.50,  effort: 'none' },
  'anthropic/claude-sonnet-5.6':  { input: 2.00, output: 10.00, effort: 'low' },
  'openai/gpt-6-luna':            { input: 0.10, output: 0.50,  effort: 'none' },
  'openai/gpt-6-sol':             { input: 2.00, output: 10.00, effort: 'none' },
}

export const ALLOWED_MODELS = Object.keys(MODELS)

// Token limit and reasoning effort, in the field names each API expects:
// OpenAI's own, or OpenRouter's `reasoning` extension.
export function outputOptions(model: string, maxTokens: number) {
  const effort = MODELS[model]?.effort ?? 'none'

  return model.startsWith('openai/')
    ? { max_completion_tokens: maxTokens, reasoning_effort: effort }
    : { max_tokens: maxTokens, reasoning: { effort } }
}

// One piece of OpenRouter's reasoning_details. Fields beyond these are provider
// specific and must be passed back untouched.
export interface ReasoningDetail {
  type:       string
  index?:     number
  text?:      string | null
  summary?:   string | null
  signature?: string | null
  [key: string]: unknown
}

// Adds a streamed fragment to the reasoning collected so far. Fragments of one
// block are joined, because the provider checks the block's signature against
// its whole text. Encrypted blocks arrive complete and are never joined.
export function appendReasoning(details: ReasoningDetail[], fragment: ReasoningDetail): void {
  const last = details.at(-1)
  const continuesLast = last !== undefined
    && last.type === fragment.type
    && last.index === fragment.index
    && fragment.type !== 'reasoning.encrypted'

  if (!continuesLast) {
    details.push({ ...fragment })
    return
  }

  if (fragment.text)      last.text      = (last.text ?? '') + fragment.text
  if (fragment.summary)   last.summary   = (last.summary ?? '') + fragment.summary
  if (fragment.signature) last.signature = fragment.signature
}
