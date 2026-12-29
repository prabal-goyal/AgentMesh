import { ApiError, errorFromResponse, type ErrorCode } from '../lib/errors'

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'

export interface Plan {
  nodes: Array<{
    id: string
    type: string
    label: string
    systemPrompt: string
    model: string
    condition?: string   // only present on conditional nodes
  }>
  edges: Array<{
    source: string
    target: string
    sourceHandle?: string  // 'yes' or 'no' for edges from conditional nodes
  }>
}

export async function generatePlan(goal: string): Promise<Plan> {
  const res = await fetch(`${API_BASE}/api/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ goal }),
  })

  if (!res.ok) throw await errorFromResponse(res)

  return res.json()
}

// Mirror of the backend StreamEvent type
export type StreamEvent =
  | { type: 'node_start';   nodeId: string; label: string }
  | { type: 'node_token';   nodeId: string; token: string }
  | { type: 'node_done';    nodeId: string; output: string }
  | { type: 'node_skipped'; nodeId: string }
  | { type: 'run_usage';    nodeId: string; model: string; inputTokens: number; outputTokens: number; cost: number; ttftMs: number | null; durationMs: number }
  | { type: 'done' }
  | { type: 'error'; code: ErrorCode; nodeId?: string; durationMs?: number }

// Opens a streaming connection and calls onEvent for every SSE event.
// Uses fetch + ReadableStream instead of EventSource because we POST a body.
export async function streamExecuteWorkflow(
  payload: {
    nodes: Array<{ id: string; label: string; model: string; systemPrompt: string; nodeType?: string; condition?: string }>
    edges: Array<{ source: string; target: string; sourceHandle?: string }>
    goal: string
  },
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/execute/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  })

  // Quota and validation both reject before the SSE stream opens, so a
  // failure here is a normal JSON body.
  if (!res.ok) throw await errorFromResponse(res)
  if (!res.body) throw new ApiError('interrupted')

  const reader  = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer    = ''
  let finished  = false

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    // { stream: true } handles multi-byte characters split across chunks
    buffer += decoder.decode(value, { stream: true })

    // SSE events are separated by \n\n — keep incomplete last part in buffer
    const parts = buffer.split('\n\n')
    buffer = parts.pop() ?? ''

    for (const part of parts) {
      const dataLine = part.split('\n').find((l) => l.startsWith('data: '))
      if (!dataLine) continue
      const event = JSON.parse(dataLine.slice(6)) as StreamEvent
      if (event.type === 'done') finished = true
      onEvent(event)
    }
  }

  // The server always sends 'done' last, so a stream without it was cut off.
  if (!finished) throw new ApiError('interrupted')
}
