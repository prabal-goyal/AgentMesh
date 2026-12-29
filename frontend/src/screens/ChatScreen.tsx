import { useEffect, useState } from 'react'
import { useWorkflowStore }    from '../store/workflowStore'
import { generatePlan, type Plan } from '../api/client'
import { AppHeader, Button, ErrorNotice } from '../components/ui'
import { TeamLine } from '../components/TeamLine'
import { describeCondition } from '../lib/condition'
import { describeError, type ErrorText } from '../lib/errors'
import { planToGraph } from '../lib/graph'
import { ROLES, modelName } from '../lib/roles'
import type { NodeType } from '../types/workflow'

// The free server sleeps when idle, and waking it takes up to a minute
const SLOW_AFTER_MS = 6_000

const LIST_FORMAT = new Intl.ListFormat('en')

function describeStart(plan: Plan, stepId: string): string {
  const names = plan.edges
    .filter((edge) => edge.target === stepId)
    .map((edge) => {
      const name = plan.nodes.find((n) => n.id === edge.source)?.label ?? 'the previous step'
      return edge.sourceHandle ? `“${name}” (if ${edge.sourceHandle})` : name
    })

  return names.length === 0 ? 'Starts right away' : `Starts after ${LIST_FORMAT.format(names)}`
}

export function ChatScreen() {
  const goal        = useWorkflowStore((s) => s.goal)
  const setScreen   = useWorkflowStore((s) => s.setScreen)
  const setWorkflow = useWorkflowStore((s) => s.setWorkflow)

  const [attempt, setAttempt] = useState(1)
  const [slow, setSlow]       = useState(false)
  const [error, setError]     = useState<ErrorText | null>(null)
  const [plan, setPlan]       = useState<Plan | null>(null)

  useEffect(() => {
    let cancelled = false
    const slowTimer = setTimeout(() => setSlow(true), SLOW_AFTER_MS)

    // Deferred a tick so React's development double-mount can't pay for two plans
    const startTimer = setTimeout(async () => {
      try {
        const result = await generatePlan(goal)
        if (!cancelled) setPlan(result)
      } catch (err) {
        console.error('Planning failed:', err)
        if (!cancelled) setError(describeError(err))
      } finally {
        clearTimeout(slowTimer)
      }
    }, 0)

    return () => {
      cancelled = true
      clearTimeout(startTimer)
      clearTimeout(slowTimer)
    }
  }, [goal, attempt])

  function tryAgain() {
    setError(null)
    setSlow(false)
    setAttempt((n) => n + 1)
  }

  function openPlan() {
    if (!plan) return
    const { nodes, edges } = planToGraph(plan)
    setWorkflow(nodes, edges)
    setScreen('builder')
  }

  const editTask = () => setScreen('home')

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <AppHeader onHome={editTask} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-10 pb-16 sm:px-6 sm:pt-14">
        <h1 className="text-3xl font-bold tracking-[-0.02em] text-balance sm:text-[38px]">
          {plan ? 'Here’s the plan' : error ? 'The plan isn’t ready' : 'Choosing your team'}
        </h1>

        <blockquote className="mt-5 border-l-2 border-brand pl-4 text-base leading-relaxed whitespace-pre-wrap">
          {goal}
        </blockquote>

        <div className="mt-8" aria-live="polite">
          {error && (
            <ErrorNotice error={error}>
              <Button look="primary" onClick={tryAgain}>Try again</Button>
              <Button onClick={editTask}>Edit the task</Button>
            </ErrorNotice>
          )}

          {!plan && !error && (
            <>
              <div className="space-y-6" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex animate-pulse items-center gap-4">
                    <div className="size-9 rounded-full bg-line" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-40 rounded bg-line" />
                      <div className="h-3 w-3/4 rounded bg-surface" />
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-8 text-[15px] leading-relaxed text-muted">
                {slow
                  ? 'The server was asleep and is waking up. This can take up to a minute, only the first time.'
                  : 'Working out who should do what. This takes a few seconds.'}
              </p>
            </>
          )}

          {plan && (
            <>
              <TeamLine
                members={plan.nodes.map((n) => {
                  const type = n.type as NodeType
                  return {
                    id: n.id,
                    type,
                    title: n.label,
                    body: (
                      <>
                        <p>{type === 'conditional' ? describeCondition(n.condition) : ROLES[type].does}</p>
                        <p className="mt-0.5 text-[13px]">
                          {describeStart(plan, n.id)}
                          {n.model && `, using ${modelName(n.model)}`}
                        </p>
                      </>
                    ),
                  }
                })}
              />
              <div className="mt-10 flex flex-wrap items-center gap-2 border-t border-line pt-6">
                <Button look="primary" onClick={openPlan}>Use this plan</Button>
                <Button onClick={editTask}>Edit the task</Button>
                <p className="w-full pt-1 text-sm text-muted sm:w-auto sm:pt-0 sm:pl-2">Next you can adjust any step, then run it.</p>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
