import { useWorkflowStore } from '../store/workflowStore'
import { STATUS_TEXT } from '../lib/roles'
import { splitOutput, stripMarkdown } from '../lib/output'
import type { WorkflowNodeData } from '../types/workflow'
import { TeamLine } from './TeamLine'

const PREVIEW_CHARS = 220

function describeProgress(data: WorkflowNodeData): string {
  const { searches, text: rawText } = splitOutput(data.output)
  const text = stripMarkdown(rawText)

  if (data.status === 'error')   return data.error ?? STATUS_TEXT.error
  if (data.status === 'skipped') return 'Not needed for this result'
  if (data.status === 'idle')    return 'Waiting for its turn'
  // Show the end of the text, which is the part being written
  if (text.length > PREVIEW_CHARS) return `…${text.slice(-PREVIEW_CHARS)}`
  if (text) return text
  return searches.length > 0 ? `Searching the web for “${searches.at(-1)}”` : 'Getting started…'
}

export function RunProgress() {
  const nodes    = useWorkflowStore((s) => s.nodes)
  const settled  = nodes.filter((n) => n.data.status !== 'idle' && n.data.status !== 'running').length

  return (
    <section aria-labelledby="progress">
      <h2 id="progress" className="text-xl font-bold tracking-tight">Your team is working</h2>
      <p className="mt-1 mb-6 text-sm text-muted" role="status">{settled} of {nodes.length} steps finished</p>
      <TeamLine
        members={nodes.map(({ id, data }) => ({
          id,
          type:    data.nodeType,
          working: data.status === 'running',
          faded:   data.status === 'idle' || data.status === 'skipped',
          title: (
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate">{data.label}</span>
              <span className={`shrink-0 text-[13px] font-medium ${data.status === 'error' ? 'text-danger' : 'text-brand'}`}>
                {data.status === 'idle' ? '' : STATUS_TEXT[data.status]}
              </span>
            </span>
          ),
          body: <p className="text-[13px] break-words whitespace-pre-wrap">{describeProgress(data)}</p>,
        }))}
      />
    </section>
  )
}
