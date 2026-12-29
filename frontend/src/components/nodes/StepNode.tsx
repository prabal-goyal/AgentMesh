import { Handle, Position, type NodeProps } from '@xyflow/react'
import type { WorkflowNode, NodeStatus } from '../../types/workflow'
import { describeCondition } from '../../lib/condition'
import { ROLES, STATUS_TEXT, modelName } from '../../lib/roles'
import { RoleBadge } from '../ui'

const STATUS_BORDER: Record<NodeStatus, string> = {
  idle:    'border-line',
  running: 'border-brand',
  done:    'border-brand/50',
  error:   'border-danger/60',
  skipped: 'border-line opacity-55',
}

const HANDLE = '!size-3.5 !border-2 !border-white'
// Level with the badge, so connectors stay put when the status line appears
const MAIN_HANDLE = `${HANDLE} !top-[30px] !bg-[#6d877d]`

export function StepNode({ data, selected }: NodeProps<WorkflowNode>) {
  const role       = ROLES[data.nodeType]
  const isDecision = data.nodeType === 'conditional'

  return (
    <div className={`w-56 overflow-visible rounded-xl border-2 bg-white text-left shadow-[0_6px_16px_-10px_rgba(20,37,31,0.4)]
      ${selected ? 'border-brand ring-4 ring-brand/15' : STATUS_BORDER[data.status]}`}>
      <div className="flex items-center gap-3 p-3">
        <RoleBadge type={data.nodeType} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{data.label || 'Unnamed step'}</p>
          <p className="truncate text-xs text-muted">{isDecision ? role.name : modelName(data.model)}</p>
        </div>
      </div>

      {isDecision && (
        <div className="flex items-stretch border-t border-line pl-3 text-xs">
          <p className="min-w-0 flex-1 self-center py-2 leading-snug text-muted">{describeCondition(data.condition)}</p>
          {/* Each answer sits beside its own connector */}
          <div className="w-12 shrink-0 text-right font-semibold">
            <div className="relative py-1.5 pr-3.5 text-brand">
              Yes
              <Handle type="source" position={Position.Right} id="yes" className={`${HANDLE} !bg-brand`} />
            </div>
            <div className="relative py-1.5 pr-3.5 text-danger">
              No
              <Handle type="source" position={Position.Right} id="no" className={`${HANDLE} !bg-danger`} />
            </div>
          </div>
        </div>
      )}

      {data.status !== 'idle' && (
        <p className={`border-t border-line px-3 py-1.5 text-xs font-semibold ${data.status === 'error' ? 'text-danger' : 'text-brand'}`}>
          {STATUS_TEXT[data.status]}
        </p>
      )}

      <Handle type="target" position={Position.Left} className={MAIN_HANDLE} />
      {!isDecision && <Handle type="source" position={Position.Right} className={MAIN_HANDLE} />}
    </div>
  )
}
