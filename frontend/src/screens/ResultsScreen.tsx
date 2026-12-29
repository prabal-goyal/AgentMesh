import { useState } from 'react'
import { useWorkflowStore } from '../store/workflowStore'
import { Markdown } from '../components/Markdown'
import { AppHeader, Button, ErrorNotice, ReportLink, RoleBadge } from '../components/ui'
import { findFinalStep } from '../lib/graph'
import { formatCost, formatDuration, splitOutput } from '../lib/output'
import { STATUS_TEXT, modelName } from '../lib/roles'
import type { WorkflowNodeData } from '../types/workflow'

const COPIED_MESSAGE_MS = 2_000

function downloadText(text: string) {
  const url  = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'agentmesh-result.md'
  link.click()
  URL.revokeObjectURL(url)
}

function headline(failed: number, hasResult: boolean): string {
  if (failed === 0) return 'Your result is ready'
  return hasResult ? 'Finished, but some steps failed' : 'This run didn’t finish'
}

function StepOutput({ data }: { data: WorkflowNodeData }) {
  const { searches, text } = splitOutput(data.output)

  if (data.status === 'error')   return <ErrorNotice error={{ title: `${data.label} didn’t finish`, detail: data.error ?? '' }} />
  if (data.status === 'skipped') return <p className="text-muted">A decision sent the work another way, so this step wasn’t needed.</p>
  if (data.status !== 'done')    return <p className="text-muted">This step hasn’t run yet.</p>

  return (
    <>
      {searches.length > 0 && (
        <p className="mb-5 max-w-[70ch] rounded-lg bg-research-soft px-4 py-2.5 text-sm leading-relaxed text-research">
          Searched the web for {searches.map((query) => `“${query}”`).join(', ')}
        </p>
      )}
      <Markdown>{text || 'This step finished without writing anything.'}</Markdown>
    </>
  )
}

export function ResultsScreen() {
  const {
    nodes, edges, goal, runStartTime, runEndTime, currentRunUsage,
    setScreen, setWorkflow, setGoal, selectNode,
  } = useWorkflowStore()

  const finalStep = findFinalStep(nodes, edges)
  const [viewedId, setViewedId] = useState(finalStep?.id ?? nodes.find((n) => n.data.status === 'error')?.id ?? nodes[0]?.id)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')

  const viewed    = nodes.find((n) => n.id === viewedId)
  const viewedText = splitOutput(viewed?.data.output).text
  const failed    = nodes.filter((n) => n.data.status === 'error')
  const finished  = nodes.filter((n) => n.data.status === 'done').length

  const usage     = Object.values(currentRunUsage)
  const totalCost = usage.reduce((sum, u) => sum + u.cost, 0)
  const tokens    = usage.reduce((sum, u) => sum + u.inputTokens + u.outputTokens, 0)

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(viewedText)
      setCopyState('copied')
    } catch (err) {
      console.error('Copy failed:', err)
      setCopyState('failed')
    }
    setTimeout(() => setCopyState('idle'), COPIED_MESSAGE_MS)
  }

  function startNewTask() {
    setWorkflow([], [])
    setGoal('')
    setScreen('home')
  }

  function openStep(id: string) {
    selectNode(id)
    setScreen('builder')
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <AppHeader onHome={startNewTask}>
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={() => setScreen('builder')}>Back to workflow</Button>
          <Button look="primary" onClick={startNewTask}>New task</Button>
        </div>
      </AppHeader>

      <main className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-x-16 gap-y-10 px-4 pt-10 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <h1 className="text-3xl font-bold tracking-[-0.02em] text-balance sm:text-[38px]">
            {headline(failed.length, finalStep !== undefined)}
          </h1>
          {goal && (
            <blockquote className="mt-4 max-w-[70ch] border-l-2 border-brand pl-4 text-base leading-relaxed text-muted">{goal}</blockquote>
          )}

          {failed.length > 0 && finalStep && (
            <div className="mt-6">
              <ErrorNotice error={{
                title:  failed.length === 1 ? `${failed[0].data.label} didn’t finish` : `${failed.length} steps didn’t finish`,
                detail: 'The result below was written without their work, so it may be missing something.',
              }}>
                <Button onClick={() => openStep(failed[0].id)}>Open this step</Button>
              </ErrorNotice>
            </div>
          )}

          <section className="mt-8 border-t border-line pt-6" aria-label="Step result" aria-live="polite">
            {viewed && (
              <>
                <div className="mb-6 flex flex-wrap items-center gap-3">
                  <RoleBadge type={viewed.data.nodeType} />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-base font-semibold">{viewed.data.label}</h2>
                    {viewed.data.status === 'done' && viewed.data.model && <p className="text-[13px] text-muted">Written by {modelName(viewed.data.model)}</p>}
                  </div>
                  {viewed.data.status === 'done' && viewedText && (
                    <div className="flex gap-2">
                      <Button onClick={copyResult}>
                        <span aria-live="polite">
                          {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Couldn’t copy' : 'Copy'}
                        </span>
                      </Button>
                      <Button onClick={() => downloadText(viewedText)}>Download</Button>
                    </div>
                  )}
                  {viewed.data.status === 'error' && <Button onClick={() => openStep(viewed.id)}>Open this step</Button>}
                </div>
                <StepOutput data={viewed.data} />
              </>
            )}
          </section>
        </div>

        <aside className="self-start">
          <h2 className="text-base font-semibold">Who did what</h2>
          <ul className="mt-3 -mx-2 space-y-1">
            {nodes.map(({ id, data }) => (
              <li key={id}>
                <button type="button" onClick={() => setViewedId(id)} aria-pressed={id === viewedId}
                  className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-surface aria-pressed:bg-brand-soft">
                  <RoleBadge type={data.nodeType} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{data.label}</span>
                    <span className={`block text-[13px] ${data.status === 'error' ? 'text-danger' : 'text-muted'}`}>
                      {id === finalStep?.id ? 'Final result' : data.status === 'idle' ? 'Not run' : STATUS_TEXT[data.status]}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <dl className="mt-6 grid grid-cols-[1fr_auto] gap-y-2 border-t border-line pt-5 text-sm">
            <dt className="text-muted">Steps finished</dt>
            <dd className="text-right font-semibold tabular-nums">{finished} of {nodes.length}</dd>
            {runStartTime && runEndTime && (
              <>
                <dt className="text-muted">Time</dt>
                <dd className="text-right font-semibold tabular-nums">{formatDuration(runEndTime - runStartTime)}</dd>
              </>
            )}
            <dt className="text-muted">AI cost</dt>
            <dd className="text-right font-semibold tabular-nums">{formatCost(totalCost)}</dd>
          </dl>

          {usage.length > 0 && (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer rounded text-muted hover:text-brand">Usage details</summary>
              <ul className="mt-3 space-y-2">
                {usage.map((u) => (
                  <li key={u.nodeId} className="flex justify-between gap-3">
                    <span className="truncate">{nodes.find((n) => n.id === u.nodeId)?.data.label}</span>
                    <span className="shrink-0 text-muted tabular-nums">${u.cost.toFixed(5)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-muted">{tokens.toLocaleString()} tokens in total</p>
            </details>
          )}

          <p className="mt-6 border-t border-line pt-5 text-[13px] leading-relaxed text-muted">
            AI can be wrong. Check important facts before you rely on them.
          </p>
          <p className="mt-3"><ReportLink /></p>
        </aside>
      </main>
    </div>
  )
}
