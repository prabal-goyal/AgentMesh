import { useEffect, useRef, useState } from 'react'
import { streamExecuteWorkflow, type StreamEvent } from '../api/client'
import { ApiError, describeError, toErrorCode, type ErrorText } from '../lib/errors'
import { useWorkflowStore } from '../store/workflowStore'

function applyEvent(event: StreamEvent) {
  const store = useWorkflowStore.getState()

  switch (event.type) {
    case 'node_start':   return store.setNodeStatus(event.nodeId, 'running')
    case 'node_token':   return store.appendNodeOutput(event.nodeId, event.token)
    case 'node_done': {
      // Decision steps don't stream; their answer only arrives here
      store.setNodeOutput(event.nodeId, event.output)
      return store.setNodeStatus(event.nodeId, 'done')
    }
    case 'node_skipped': return store.setNodeStatus(event.nodeId, 'skipped')
    case 'run_usage':
      return store.recordNodeUsage({
        nodeId: event.nodeId, label: event.nodeId, model: event.model,
        inputTokens: event.inputTokens, outputTokens: event.outputTokens, cost: event.cost,
      })
    case 'done':         return
    case 'error': {
      const error = new ApiError(toErrorCode(event.code))
      // Without a step to blame, the whole run failed
      if (!event.nodeId) throw error
      return store.failNode(event.nodeId, describeError(error).detail)
    }
  }
}

// Steps caught mid-answer when a run ends early go back to "not run yet".
function releaseRunningSteps() {
  const store = useWorkflowStore.getState()
  for (const node of store.nodes) {
    if (node.data.status === 'running') store.setNodeStatus(node.id, 'idle')
  }
}

export function useWorkflowRun() {
  const controllerRef = useRef<AbortController | null>(null)
  const [error, setError] = useState<ErrorText | null>(null)

  // Leaving the screen stops the run, which also stops it costing money
  useEffect(() => () => controllerRef.current?.abort(), [])

  async function run() {
    const store = useWorkflowStore.getState()
    if (store.executing) return

    const controller = new AbortController()
    controllerRef.current = controller

    setError(null)
    store.resetExecution()
    store.selectNode(null)
    store.setExecuting(true)
    store.setScreen('running')
    const startedAt = Date.now()

    try {
      await streamExecuteWorkflow(
        {
          nodes: store.nodes.map(({ id, data }) => ({
            id,
            label:        data.label,
            model:        data.model,
            systemPrompt: data.systemPrompt,
            nodeType:     data.nodeType,
            condition:    data.condition,
          })),
          // sourceHandle tells the executor which branch (yes/no) an edge is on
          edges: store.edges.map((e) => ({
            source:       e.source,
            target:       e.target,
            sourceHandle: e.sourceHandle ?? undefined,
          })),
          goal: store.goal,
        },
        applyEvent,
        controller.signal
      )
      store.setRunTiming(startedAt, Date.now())
      store.setScreen('results')
    } catch (err) {
      releaseRunningSteps()
      if (!controller.signal.aborted) {
        console.error('Run failed:', err)
        setError(describeError(err))
      }
      // On abort the user may already have gone elsewhere; don't pull them back
      if (useWorkflowStore.getState().screen === 'running') store.setScreen('builder')
    } finally {
      store.setExecuting(false)
    }
  }

  return { run, stop: () => controllerRef.current?.abort(), error }
}
