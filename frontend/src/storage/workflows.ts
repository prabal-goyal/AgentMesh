import type { WorkflowNode, WorkflowEdge } from '../types/workflow'

const STORAGE_KEY = 'agentmesh_workflows'

export interface SavedWorkflow {
  id:        string
  name:      string
  goal?:     string  // absent on workflows saved before this was added
  updatedAt: string
  graph:     { nodes: WorkflowNode[]; edges: WorkflowEdge[] }
}

// localStorage is user-editable and may hold data from an older version, so
// entries the canvas could not render are dropped.
function isSavedWorkflow(value: unknown): value is SavedWorkflow {
  if (typeof value !== 'object' || value === null) return false
  const { id, name, updatedAt, graph } = value as Partial<SavedWorkflow>
  return typeof id === 'string'
    && typeof name === 'string'
    && typeof updatedAt === 'string'
    && Array.isArray(graph?.nodes)
    && Array.isArray(graph?.edges)
}

export function readWorkflows(): SavedWorkflow[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isSavedWorkflow) : []
  } catch (err) {
    console.error('Could not read saved workflows:', err)
    return []
  }
}

// Throws when storage is full or blocked — callers must tell the user.
export function writeWorkflows(workflows: SavedWorkflow[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(workflows))
}
