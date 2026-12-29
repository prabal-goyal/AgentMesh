import { useState } from 'react'
import { useWorkflowStore }      from '../store/workflowStore'
import { streamExecuteWorkflow } from '../api/client'
import { formatCondition, parseCondition } from '../lib/condition'
import { ApiError, describeError, toErrorCode } from '../lib/errors'
import { splitOutput }           from '../lib/output'
import { MODEL_CHOICES, ROLES }  from '../lib/roles'
import { Button, ErrorNotice, FIELD_CLASS, RoleBadge } from './ui'

// Limits the backend enforces, so the form can't produce a rejected run
const MAX_NAME_LENGTH         = 200
const MAX_INSTRUCTIONS_LENGTH = 8_000
const MAX_WORD_LENGTH         = 100

const LABEL_CLASS = 'mb-1.5 block text-sm font-semibold'

export function NodeConfigPanel() {
  const {
    nodes, edges, selectedNodeId, goal,
    updateNodeData, deleteNode, selectNode,
    setNodeStatus, failNode, appendNodeOutput,
  } = useWorkflowStore()

  const [retrying, setRetrying] = useState(false)
  const node = nodes.find((n) => n.id === selectedNodeId)
  if (!node) return null

  const { id, data } = node
  const role         = ROLES[data.nodeType]
  const isDecision   = data.nodeType === 'conditional'
  const condition    = parseCondition(data.condition)
  const output       = splitOutput(data.output).text
  const canRetry     = !isDecision && (data.status === 'done' || data.status === 'error')

  // Runs this step alone, giving it what the steps before it produced last time.
  async function retryStep() {
    const parents = edges.filter((e) => e.target === id).map((e) => nodes.find((n) => n.id === e.source))
    const context = parents
      .map((parent) => `[${parent?.data.label}]:\n${splitOutput(parent?.data.output).text || '(no output)'}`)
      .join('\n\n---\n\n')

    setRetrying(true)
    updateNodeData(id, { output: undefined, error: undefined, status: 'running' })

    try {
      await streamExecuteWorkflow(
        {
          nodes: [{ id, label: data.label, model: data.model, systemPrompt: data.systemPrompt, nodeType: data.nodeType }],
          edges: [],
          goal:  context ? `[CONTEXT FROM PREVIOUS STEPS]\n${context}` : goal,
        },
        (event) => {
          if      (event.type === 'node_token') appendNodeOutput(id, event.token)
          else if (event.type === 'node_done')  setNodeStatus(id, 'done')
          else if (event.type === 'error')      throw new ApiError(toErrorCode(event.code))
        }
      )
    } catch (err) {
      console.error('Retrying a step failed:', err)
      failNode(id, describeError(err).detail)
    } finally {
      setRetrying(false)
    }
  }

  return (
    <aside aria-label="Step settings"
      className="fixed inset-x-0 bottom-0 z-10 flex max-h-[75vh] flex-col rounded-t-2xl border-t border-line bg-white shadow-2xl
        md:static md:max-h-none md:w-[340px] md:shrink-0 md:rounded-none md:border-t-0 md:border-l md:shadow-none">
      <div className="flex items-center gap-3 border-b border-line py-3 pr-2 pl-5">
        <RoleBadge type={data.nodeType} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold">{role.name}</h2>
          <p className="text-[13px] leading-snug text-muted">{role.does}</p>
        </div>
        <Button look="quiet" onClick={() => selectNode(null)}>Close</Button>
      </div>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
        <div>
          <label htmlFor="step-name" className={LABEL_CLASS}>Name</label>
          <input id="step-name" value={data.label} maxLength={MAX_NAME_LENGTH} className={FIELD_CLASS}
            onChange={(e) => updateNodeData(id, { label: e.target.value })} />
        </div>

        {isDecision ? (
          <fieldset>
            <legend className={LABEL_CLASS}>Answer yes when the previous step’s text</legend>
            <div className="flex gap-2">
              <select
                aria-label="Rule"
                value={condition.mustContain ? 'mentions' : 'omits'}
                onChange={(e) => updateNodeData(id, {
                  condition: formatCondition({ ...condition, mustContain: e.target.value === 'mentions' }),
                })}
                className={`${FIELD_CLASS} !w-32 shrink-0`}
              >
                <option value="mentions">mentions</option>
                <option value="omits">leaves out</option>
              </select>
              <input aria-label="Word or phrase" value={condition.word} maxLength={MAX_WORD_LENGTH} placeholder="approved"
                onChange={(e) => updateNodeData(id, { condition: formatCondition({ ...condition, word: e.target.value }) })}
                className={FIELD_CLASS} />
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              Tip: tell the previous step to end with this exact word, so the decision is reliable.
            </p>
          </fieldset>
        ) : (
          <>
            <div>
              <label htmlFor="step-instructions" className={LABEL_CLASS}>Instructions</label>
              <textarea id="step-instructions" value={data.systemPrompt} rows={7} maxLength={MAX_INSTRUCTIONS_LENGTH}
                onChange={(e) => updateNodeData(id, { systemPrompt: e.target.value })}
                className={`${FIELD_CLASS} resize-y leading-relaxed`} />
              <p className="mt-1.5 text-[13px] text-muted">Write it as you would brief a colleague.</p>
            </div>
            <div>
              <label htmlFor="step-model" className={LABEL_CLASS}>AI model</label>
              <select id="step-model" value={data.model} className={FIELD_CLASS}
                onChange={(e) => updateNodeData(id, { model: e.target.value })}>
                {MODEL_CHOICES.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.hint})</option>)}
              </select>
            </div>
          </>
        )}

        {data.error && <ErrorNotice error={{ title: 'This step didn’t finish', detail: data.error }} />}

        {(output || retrying) && !isDecision && (
          <div>
            <h3 className={LABEL_CLASS}>Last result</h3>
            <p className="max-h-56 overflow-y-auto rounded-lg bg-surface p-3 text-[13px] leading-relaxed whitespace-pre-wrap">
              {output || 'Working…'}
            </p>
          </div>
        )}
      </div>

      <div className="flex justify-between gap-2 border-t border-line px-5 py-3">
        <Button look="quiet" className="-ml-3 hover:!text-danger" onClick={() => deleteNode(id)} disabled={retrying}>Remove step</Button>
        {canRetry || retrying
          ? <Button onClick={retryStep} disabled={retrying}>{retrying ? 'Running…' : 'Run this step again'}</Button>
          : null}
      </div>
    </aside>
  )
}
