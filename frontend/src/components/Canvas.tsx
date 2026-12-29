import { useEffect, useState } from 'react'
import { ReactFlow, Background, Controls, BackgroundVariant, type ReactFlowInstance } from '@xyflow/react'
import { useWorkflowStore } from '../store/workflowStore'
import { wouldCreateLoop } from '../lib/graph'
import type { WorkflowNode, WorkflowEdge } from '../types/workflow'
import { StepNode } from './nodes/StepNode'

// Defined outside the component: a new object on every render would make
// React Flow remount every node.
const nodeTypes = {
  research:    StepNode,
  writer:      StepNode,
  critic:      StepNode,
  custom:      StepNode,
  conditional: StepNode,
}

// Without a cap, two steps get blown up to fill the whole canvas
const FIT_VIEW_OPTIONS = { maxZoom: 1, padding: '8%' } as const

export function Canvas() {
  const { nodes, edges, executing, onNodesChange, onEdgesChange, onConnect, selectNode, selectedNodeId } =
    useWorkflowStore()
  const [flow, setFlow] = useState<ReactFlowInstance<WorkflowNode, WorkflowEdge> | null>(null)

  // The settings panel narrows the canvas and new steps land at the far right;
  // refit so neither hides part of the workflow
  const settingsOpen = selectedNodeId !== null
  const stepCount    = nodes.length
  useEffect(() => {
    if (!flow || stepCount === 0) return
    // Wait a frame for the canvas to take its new width
    const frame = requestAnimationFrame(() => flow.fitView(FIT_VIEW_OPTIONS))
    return () => cancelAnimationFrame(frame)
  }, [flow, settingsOpen, stepCount])

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      onInit={setFlow}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      isValidConnection={(connection) => !wouldCreateLoop(edges, connection)}
      onNodeClick={(_, node) => selectNode(node.id)}
      onPaneClick={() => selectNode(null)}
      nodesConnectable={!executing}
      deleteKeyCode={executing ? null : ['Backspace', 'Delete']}
      fitView
      fitViewOptions={FIT_VIEW_OPTIONS}
      forceColorMode="light"
    >
      <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} color="#cddad4" />
      <Controls showInteractive={false} fitViewOptions={FIT_VIEW_OPTIONS} />
    </ReactFlow>
  )
}
