import { create } from 'zustand'
import {
  addEdge,
  type NodeChangeset,
  type EdgeChangeset,
  type Connection,
} from '@xyflow/react'
import type { WorkflowNode, WorkflowEdge, WorkflowNodeData, NodeType, NodeStatus } from '../types/workflow'
import { branchEdgeProps, wouldCreateLoop } from '../lib/graph'
import { ROLES } from '../lib/roles'
import { readWorkflows, writeWorkflows, type SavedWorkflow } from '../storage/workflows'

// ── Screen navigation ──────────────────────────────────────────────────────
// The app is a screen-based SPA: each string maps to a full-page view
export type AppScreen = 'home' | 'chat' | 'builder' | 'running' | 'results'

// ── Cost tracking ──────────────────────────────────────────────────────────
export interface NodeUsage {
  nodeId:       string
  label:        string
  model:        string
  inputTokens:  number
  outputTokens: number
  cost:         number
}

// Default model per node type — matches our OpenRouter model strategy
const NODE_MODEL_DEFAULTS: Record<NodeType, string> = {
  research:    'google/gemini-3.5-flash-lite',
  writer:      'anthropic/claude-haiku-5.5',
  critic:      'openai/gpt-6-luna',
  custom:      'openai/gpt-6-luna',
  conditional: '',  // no AI call — evaluates a condition string, not a model
}

const NODE_PROMPT_DEFAULTS: Record<NodeType, string> = {
  research:    'You are a research agent. Thoroughly research the given topic and return a structured summary with key findings.',
  writer:      'You are a writer agent. Using the provided context, write clear and engaging content.',
  critic:      'You are a critic agent. Review the provided content and give constructive feedback on clarity, accuracy, and quality.',
  custom:      'You are a helpful AI agent. Complete the task described in the user message.',
  conditional: '',
}

const STEP_SPACING = 290

// Time and cost belong to one workflow's run, so opening another clears them
const NO_RUN_STATS = { currentRunUsage: {}, runStartTime: null, runEndTime: null }

interface WorkflowState {
  // ── Canvas state ──
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  selectedNodeId: string | null
  goal: string
  executing: boolean

  // Separate from 'goal' — a saved workflow's name is a different concept
  // from the AI Planner prompt that may (or may not) have generated it
  currentWorkflowName: string | null
  currentWorkflowId:   string | null

  // ── Saved workflows (this browser's localStorage) ──
  savedWorkflows: SavedWorkflow[]

  // ── Screen navigation ──
  screen: AppScreen

  // ── Run timing (used by ResultsScreen to show elapsed seconds) ──
  runStartTime: number | null
  runEndTime:   number | null

  // ── Cost tracking ──
  currentRunUsage: Record<string, NodeUsage>  // keyed by nodeId, built during a run

  // ── React Flow handlers ──
  onNodesChange: (changes: NodeChangeset<WorkflowNode>) => void
  onEdgesChange: (changes: EdgeChangeset<WorkflowEdge>) => void
  onConnect:     (connection: Connection) => void

  // ── Canvas actions ──
  addNode:        (type: NodeType) => void
  updateNodeData: (id: string, data: Partial<WorkflowNodeData>) => void
  deleteNode:     (id: string) => void
  selectNode:     (id: string | null) => void
  setWorkflow:    (nodes: WorkflowNode[], edges: WorkflowEdge[]) => void
  setGoal:        (goal: string) => void

  // ── Execution actions ──
  setExecuting:      (executing: boolean) => void
  setNodeStatus:     (id: string, status: NodeStatus) => void
  failNode:          (id: string, error: string) => void
  setNodeOutput:     (id: string, output: string) => void
  appendNodeOutput:  (id: string, token: string) => void
  resetExecution:    () => void

  // ── Navigation actions ──
  setScreen: (screen: AppScreen) => void

  // ── Saved workflow actions ──
  saveCurrentWorkflow: (name: string) => void
  loadSavedWorkflow:   (id: string) => void
  deleteSavedWorkflow: (id: string) => void

  // ── Timing actions ──
  setRunTiming: (start: number | null, end: number | null) => void

  // ── Cost tracking actions ──
  recordNodeUsage:  (usage: NodeUsage) => void
}

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  // Canvas starts empty — the Home screen drives workflow creation
  nodes: [],
  edges: [],
  selectedNodeId: null,
  goal: '',
  executing: false,
  currentWorkflowName: null,
  currentWorkflowId:   null,

  savedWorkflows: readWorkflows(),

  screen: 'home',
  runStartTime: null,
  runEndTime:   null,
  currentRunUsage: {},

  // React Flow calls these when the user drags, deletes, or resizes nodes/edges
  onNodesChange: (changes) =>
    set({ nodes: changes.applyTo(get().nodes) }),

  onEdgesChange: (changes) =>
    set({ edges: changes.applyTo(get().edges) }),

  // addEdge merges the new connection into the existing edges array.
  // For edges leaving a Router node, we attach a visible label and color
  // so the user can see which handle is "yes" and which is "no" on the canvas.
  onConnect: (connection) => {
    if (wouldCreateLoop(get().edges, connection)) return
    set({ edges: addEdge({ ...connection, ...branchEdgeProps(connection.sourceHandle) }, get().edges) })
  },

  addNode: (type) => {
    const id = crypto.randomUUID()
    // To the right of everything else, so a new step never lands on another
    const rightmost = get().nodes.toSorted((a, b) => a.position.x - b.position.x).at(-1)
    const newNode: WorkflowNode = {
      id,
      type,
      position: rightmost
        ? { x: rightmost.position.x + STEP_SPACING, y: rightmost.position.y }
        : { x: 0, y: 0 },
      data: {
        label:        ROLES[type].name,
        nodeType:     type,
        model:        NODE_MODEL_DEFAULTS[type],
        systemPrompt: NODE_PROMPT_DEFAULTS[type],
        status:       'idle',
        ...(type === 'conditional' ? { condition: '' } : {}),
      },
    }
    set({ nodes: [...get().nodes, newNode], selectedNodeId: id })
  },

  updateNodeData: (id, data) =>
    set({
      nodes: get().nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...data } } : n
      ),
    }),

  deleteNode: (id) =>
    set({
      nodes:          get().nodes.filter((n) => n.id !== id),
      edges:          get().edges.filter((e) => e.source !== id && e.target !== id),
      selectedNodeId: get().selectedNodeId === id ? null : get().selectedNodeId,
    }),

  selectNode: (id) => set({ selectedNodeId: id }),

  // Replaces the entire canvas with a new set of nodes and edges. Also clears
  // currentWorkflowName — whatever was previously loaded/saved no longer
  // matches what's on the canvas now. loadSavedWorkflow sets it back
  // immediately after, since that's the one case where it should carry over.
  setWorkflow: (nodes, edges) => set({ nodes, edges, selectedNodeId: null, currentWorkflowName: null, currentWorkflowId: null, ...NO_RUN_STATS }),

  setGoal:      (goal)      => set({ goal }),
  setExecuting: (executing) => set({ executing }),

  setNodeStatus: (id, status) =>
    set({
      nodes: get().nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, status } } : n
      ),
    }),

  failNode: (id, error) => get().updateNodeData(id, { status: 'error', error }),

  setNodeOutput: (id, output) =>
    set({
      nodes: get().nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, output } } : n
      ),
    }),

  appendNodeOutput: (id, token) =>
    set({
      nodes: get().nodes.map((n) =>
        n.id === id
          ? { ...n, data: { ...n.data, output: (n.data.output ?? '') + token } }
          : n
      ),
    }),

  resetExecution: () =>
    set({
      currentRunUsage: {},
      nodes: get().nodes.map((n) => ({
        ...n,
        data: { ...n.data, status: 'idle', output: undefined, error: undefined },
      })),
    }),

  // ── Navigation ──
  setScreen: (screen) => set({ screen }),

  // ── Timing ──
  setRunTiming: (start, end) => set({ runStartTime: start, runEndTime: end }),

  // ── Cost tracking ──
  recordNodeUsage: (usage) =>
    set({ currentRunUsage: { ...get().currentRunUsage, [usage.nodeId]: usage } }),

  // ── Saved workflows ──
  // Each write re-reads storage first, so a save made in another tab survives.
  // State is set only after the write succeeds: a full disk quota throws, and
  // the UI must not list a workflow that was never stored.
  saveCurrentWorkflow: (name) => {
    const { nodes, edges, goal, currentWorkflowId, currentWorkflowName } = get()
    // Same name means "save my changes"; a new name means "save a copy".
    const isUpdate = currentWorkflowId !== null && name === currentWorkflowName
    const saved: SavedWorkflow = {
      id:        isUpdate ? currentWorkflowId : crypto.randomUUID(),
      name,
      goal,
      updatedAt: new Date().toISOString(),
      graph:     { nodes, edges },
    }
    const savedWorkflows = [saved, ...readWorkflows().filter((w) => w.id !== saved.id)]
    writeWorkflows(savedWorkflows)
    set({ savedWorkflows, currentWorkflowName: name, currentWorkflowId: saved.id })
  },

  loadSavedWorkflow: (id) => {
    const workflow = get().savedWorkflows.find((w) => w.id === id)
    if (!workflow) return
    set({
      nodes:               workflow.graph.nodes,
      edges:               workflow.graph.edges,
      selectedNodeId:      null,
      currentWorkflowName: workflow.name,
      currentWorkflowId:   workflow.id,
      ...NO_RUN_STATS,
      goal:                workflow.goal ?? '',
      screen:              'builder',
    })
  },

  deleteSavedWorkflow: (id) => {
    const savedWorkflows = readWorkflows().filter((w) => w.id !== id)
    writeWorkflows(savedWorkflows)
    set({ savedWorkflows })
  },
}))
