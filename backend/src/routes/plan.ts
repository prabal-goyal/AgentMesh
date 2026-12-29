import { Router } from 'express'
import { resolveModel } from '../lib/openrouter.js'
import { outputOptions } from '../lib/models.js'
import { planQuota } from '../middleware/runQuota.js'
import { executeRequestSchema, planRequestSchema, formatIssues } from '../lib/validation.js'

const router = Router()

// Planning is a paid gpt-6-luna call, so it is capped like execute.
router.use(planQuota)

// Keyed on the trimmed goal string — resets on server restart, which is fine
// and bounded because anyone can add entries to it.
const planCache = new Map<string, object>()
const MAX_CACHED_PLANS = 500

// The system prompt is the contract we give the model.
// It must be extremely precise — the frontend depends on this exact JSON shape.
// Exported so the eval harness (src/eval/planner-eval.ts) tests the prompt we
// actually ship, rather than a copy that silently drifts out of sync.
export const PLANNER_SYSTEM_PROMPT = `You are an AI workflow planner. Return ONLY a raw JSON object — no markdown, no explanation.

JSON shape:
{"nodes":[{"id":"1","type":"research","label":"Short Name","systemPrompt":"...","model":"google/gemini-3.5-flash-lite"}],"edges":[{"source":"1","target":"2"}]}

Node types and models:
- "research"    → google/gemini-3.5-flash-lite
- "writer"      → anthropic/claude-haiku-5.5
- "critic"      → openai/gpt-6-luna
- "custom"      → openai/gpt-6-luna
- "conditional" → model:"" (no AI call — routes on text condition)

Conditional nodes: add "condition":"contains:keyword" or "not-contains:keyword". Edges from them need "sourceHandle":"yes" or "no". Ask the prior node to end with the keyword so matching is reliable.

Rules:
- 2 to 4 nodes max
- Sequential string ids: "1","2","3"
- Forward-only edges, no cycles
- Each systemPrompt must be role-specific and end with: "Be concise. Maximum 200 words."
- Only use conditional when branching genuinely helps`

export const PLANNER_MODEL = 'openai/gpt-6-luna'

// Returns the planner's raw reply. Shared with the eval harness, so the eval
// sends exactly the request that production sends.
export async function requestPlan(goal: string): Promise<string> {
  const { client, model } = resolveModel(PLANNER_MODEL)
  const response = await client.chat.completions.create({
    model,
    response_format: { type: 'json_object' },
    // cap at 1024 — a workflow JSON with 5 nodes needs ~400 tokens at most
    ...outputOptions(PLANNER_MODEL, 1024),
    messages: [
      { role: 'system', content: PLANNER_SYSTEM_PROMPT },
      { role: 'user',   content: goal },
    ],
  })
  return response.choices[0]?.message.content ?? '{}'
}

export interface PlannedNode {
  type?: unknown
  model?: unknown
  condition?: unknown
}

export interface PlannedEdge {
  sourceHandle?: unknown
}

export interface Plan {
  nodes?: PlannedNode[]
  edges?: PlannedEdge[]
}

// The prompt above tells the model which model string each node type takes, but
// it still omits the field outright on a good fraction of goals — the eval
// harness measured it failing on 7 of 15. A node with no model reaches the
// canvas as model: undefined and then fails execute-time validation with an
// opaque error, so fill it in here rather than shipping an unusable plan.
const MODEL_BY_NODE_TYPE: Record<string, string> = {
  research:    'google/gemini-3.5-flash-lite',
  writer:      'anthropic/claude-haiku-5.5',
  critic:      'openai/gpt-6-luna',
  custom:      'openai/gpt-6-luna',
  conditional: '',  // no AI call — evaluates a condition string, not a model
}

export function normalizePlan(plan: Plan) {
  if (!Array.isArray(plan.nodes)) return

  // Models write null for "not applicable", which execute-time validation and
  // React Flow both reject. Absent is what they expect.
  plan.edges = Array.isArray(plan.edges) ? plan.edges : []
  for (const edge of plan.edges) {
    if (edge?.sourceHandle === null) delete edge.sourceHandle
  }

  for (const node of plan.nodes) {
    if (!node) continue   // left for isRunnablePlan to reject
    if (node.condition === null) delete node.condition

    const nodeType = String(node.type ?? '')
    const fallback = MODEL_BY_NODE_TYPE[nodeType]
    if (fallback === undefined) continue          // unknown type — leave it for the client to reject

    if (typeof node.model !== 'string' || (!node.model && nodeType !== 'conditional')) {
      node.model = fallback
    }
  }
}

// Checks a plan against the same schema that will judge it at run time, so a
// broken plan fails here with a retry message rather than on the canvas.
export function isRunnablePlan(plan: Plan): boolean {
  if (!Array.isArray(plan?.nodes)) return false
  if (!plan.nodes.every((node) => String(node?.type) in MODEL_BY_NODE_TYPE)) return false

  return executeRequestSchema.safeParse({
    nodes: plan.nodes.map((node) => ({ ...node, nodeType: node.type })),
    edges: plan.edges,
  }).success
}

router.post('/', async (req, res) => {
  const parsed = planRequestSchema.safeParse(req.body)

  if (!parsed.success) {
    res.status(400).json({ code: 'invalid_request', error: formatIssues(parsed.error) })
    return
  }

  const { goal } = parsed.data

  const cacheKey = goal.trim().toLowerCase()
  const cached = planCache.get(cacheKey)
  if (cached) {
    res.json(cached)
    return
  }

  const raw = await requestPlan(goal)

  // Never assume the model returned what we asked for. response_format:
  // json_object makes this unlikely, not impossible, and an unhandled throw
  // here would surface as an opaque 500.
  let plan: Plan
  try {
    plan = JSON.parse(raw)
  } catch {
    res.status(502).json({ code: 'plan_failed', error: 'The planner returned malformed JSON. Please try again.' })
    return
  }

  if (plan) normalizePlan(plan)
  if (!isRunnablePlan(plan)) {
    res.status(502).json({ code: 'plan_failed', error: 'The planner returned an unusable workflow. Please try again.' })
    return
  }

  // Maps iterate in insertion order, so the first key is the oldest entry
  const oldestKey = planCache.keys().next().value
  if (planCache.size >= MAX_CACHED_PLANS && oldestKey !== undefined) planCache.delete(oldestKey)
  planCache.set(cacheKey, plan)
  res.json(plan)
})

export default router
