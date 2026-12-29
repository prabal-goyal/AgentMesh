import type { Plan } from '../api/client'
import type { WorkflowNode, WorkflowEdge, NodeType } from '../types/workflow'
import { parseCondition } from './condition'

interface Link {
  source: string
  target: string
}

const COLUMN_WIDTH = 290
const ROW_HEIGHT   = 170

// Matches the limit the backend enforces
const MAX_STEPS = 20

export function branchEdgeProps(handle: string | null | undefined) {
  if (handle !== 'yes' && handle !== 'no') return {}
  const color = handle === 'yes' ? 'var(--color-brand)' : 'var(--color-danger)'
  return {
    label:        handle === 'yes' ? 'Yes' : 'No',
    style:        { stroke: color },
    labelStyle:   { fill: color, fontWeight: 600, fontSize: 12 },
    labelBgStyle: { fill: '#ffffff' },
  }
}

// How many handoffs happen before each step can start. Plans are acyclic (the
// backend checks), so the recursion always ends.
function stepDepths(ids: string[], links: Link[]): Map<string, number> {
  const depths = new Map<string, number>()

  function depthOf(id: string): number {
    const known = depths.get(id)
    if (known !== undefined) return known
    const parents = links.filter((link) => link.target === id).map((link) => depthOf(link.source))
    const depth = parents.length === 0 ? 0 : Math.max(...parents) + 1
    depths.set(id, depth)
    return depth
  }

  ids.forEach(depthOf)
  return depths
}

// Lays steps out left to right in the order they run. Steps that run at the
// same time share a column.
export function planToGraph(plan: Plan): { nodes: WorkflowNode[]; edges: WorkflowEdge[] } {
  const depths = stepDepths(plan.nodes.map((n) => n.id), plan.edges)
  const filledRows = new Map<number, number>()

  const nodes: WorkflowNode[] = plan.nodes.map((n) => {
    const column = depths.get(n.id) ?? 0
    const row = filledRows.get(column) ?? 0
    filledRows.set(column, row + 1)

    return {
      id:       n.id,
      type:     n.type,
      position: { x: column * COLUMN_WIDTH, y: row * ROW_HEIGHT },
      data: {
        label:        n.label,
        nodeType:     n.type as NodeType,  // the backend only returns known types
        model:        n.model,
        systemPrompt: n.systemPrompt,
        status:       'idle',
        ...(n.condition !== undefined ? { condition: n.condition } : {}),
      },
    }
  })

  const edges: WorkflowEdge[] = plan.edges.map((e, i) => ({
    id:           `e-${i}`,
    source:       e.source,
    target:       e.target,
    sourceHandle: e.sourceHandle,
    ...branchEdgeProps(e.sourceHandle),
  }))

  return { nodes, edges }
}

export function wouldCreateLoop(links: Link[], { source, target }: Link): boolean {
  const queue   = [target]
  const visited = new Set<string>()

  while (queue.length > 0) {
    const id = queue.pop()!
    if (id === source) return true
    if (visited.has(id)) continue
    visited.add(id)
    queue.push(...links.filter((link) => link.source === id).map((link) => link.target))
  }
  return false
}

// The one thing to fix before this workflow can run, or null when it's ready.
export function findProblem(goal: string, nodes: WorkflowNode[]): string | null {
  if (nodes.length === 0) return 'Add at least one step.'
  if (nodes.length > MAX_STEPS) return `Use ${MAX_STEPS} steps or fewer.`
  if (!goal.trim()) return 'Describe the task so your team knows what to do.'

  for (const { data } of nodes) {
    if (!data.label.trim()) return 'Give every step a name.'
    if (data.nodeType === 'conditional') {
      if (!parseCondition(data.condition).word.trim()) return `Choose a word for “${data.label}” to look for.`
    } else if (!data.systemPrompt.trim()) {
      return `Add instructions for “${data.label}”.`
    }
  }
  return null
}

// The step whose output is the result: the last finished one that didn't hand
// its work to another finished step.
export function findFinalStep(nodes: WorkflowNode[], edges: Link[]): WorkflowNode | undefined {
  const finished = nodes.filter((n) => n.data.status === 'done' && n.data.nodeType !== 'conditional' && n.data.output)
  const finishedIds = new Set(finished.map((n) => n.id))
  const endpoints = finished.filter((n) => !edges.some((e) => e.source === n.id && finishedIds.has(e.target)))
  return endpoints.at(-1) ?? finished.at(-1)
}

// The finished steps whose work this step reads. Decisions are looked through,
// as the backend does: they choose a path but have no work of their own.
export function findInputSteps(stepId: string, nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowNode[] {
  const inputs = edges
    .filter((edge) => edge.target === stepId)
    .flatMap((edge) => {
      const source = nodes.find((n) => n.id === edge.source)
      if (source?.data.status !== 'done') return []
      if (source.data.nodeType !== 'conditional') return [source]

      const answer   = source.data.output?.endsWith('YES') ? 'yes' : 'no'
      const notTaken = edge.sourceHandle && edge.sourceHandle !== answer
      return notTaken ? [] : findInputSteps(source.id, nodes, edges)
    })
  return [...new Set(inputs)]
}
