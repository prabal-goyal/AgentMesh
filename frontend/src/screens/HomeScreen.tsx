import { useRef, useState } from 'react'
import { useWorkflowStore } from '../store/workflowStore'
import { MyWorkflowsPanel } from '../components/MyWorkflowsPanel'
import { TeamLine, type TeamMember } from '../components/TeamLine'
import { AppHeader, Button, ReportLink } from '../components/ui'

const MAX_TASK_LENGTH = 2_000

interface Example {
  name: string
  task: string
  team: TeamMember[]
}

const EXAMPLES: Example[] = [
  {
    name: 'Compare tools',
    task: 'Compare Linear, Jira and Asana for a 20-person engineering team, and recommend one with reasons.',
    team: [
      { id: '1', type: 'research', title: 'Researcher', body: 'Looks up current pricing, limits and integrations' },
      { id: '2', type: 'critic',   title: 'Reviewer',   body: 'Questions weak claims and missing trade-offs' },
      { id: '3', type: 'writer',   title: 'Writer',     body: 'Writes a one-page recommendation' },
    ],
  },
  {
    name: 'Size up a market',
    task: 'Research the market for AI customer support tools. Summarise the main players, their pricing and the gaps.',
    team: [
      { id: '1', type: 'research', title: 'Player researcher',  body: 'Finds who leads and what they charge' },
      { id: '2', type: 'research', title: 'Demand researcher',  body: 'Finds what buyers say is missing' },
      { id: '3', type: 'writer',   title: 'Writer',             body: 'Combines both into a short market brief' },
    ],
  },
  {
    name: 'Decide build or buy',
    task: 'Should a small SaaS company build or buy its login system? Give a recommendation with the trade-offs.',
    team: [
      { id: '1', type: 'research', title: 'Researcher', body: 'Gathers typical costs, risks and timelines' },
      { id: '2', type: 'custom',   title: 'Specialist', body: 'Argues the case for each option' },
      { id: '3', type: 'writer',   title: 'Writer',     body: 'Makes the call and explains why' },
    ],
  },
  {
    name: 'Announce a launch',
    task: 'Write a launch announcement for a new analytics dashboard aimed at finance teams, then review and tighten it.',
    team: [
      { id: '1', type: 'writer', title: 'Writer',   body: 'Drafts the announcement' },
      { id: '2', type: 'critic', title: 'Reviewer', body: 'Marks jargon and anything unclear' },
      { id: '3', type: 'writer', title: 'Editor',   body: 'Rewrites it using the review' },
    ],
  },
]

export function HomeScreen() {
  const goal              = useWorkflowStore((s) => s.goal)
  const setGoal           = useWorkflowStore((s) => s.setGoal)
  const setScreen         = useWorkflowStore((s) => s.setScreen)
  const setWorkflow       = useWorkflowStore((s) => s.setWorkflow)
  const savedWorkflows    = useWorkflowStore((s) => s.savedWorkflows)
  const loadSavedWorkflow = useWorkflowStore((s) => s.loadSavedWorkflow)

  const taskRef = useRef<HTMLTextAreaElement>(null)
  const [example, setExample]   = useState(EXAMPLES[0])
  const [showSaved, setShowSaved] = useState(false)

  function planTask() {
    if (goal.trim()) setScreen('chat')
  }

  function chooseExample(next: Example) {
    setExample(next)
    setGoal(next.task)
    taskRef.current?.focus()
  }

  function startFromScratch() {
    setWorkflow([], [])
    setScreen('builder')
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <AppHeader>
        <div className="ml-auto flex items-center gap-1">
          {savedWorkflows.length > 0 && (
            <Button look="quiet" onClick={() => setShowSaved(true)}>My workflows</Button>
          )}
        </div>
      </AppHeader>

      <main className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-x-16 gap-y-12 px-4 pt-10 pb-12 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:pt-16">
        <div>
          <h1 className="max-w-[17ch] text-4xl leading-[1.08] font-bold tracking-[-0.025em] text-balance sm:text-[52px]">
            Give a task to a team of AI specialists
          </h1>
          <p className="mt-5 max-w-[54ch] text-lg leading-relaxed text-muted">
            Describe what you need. AgentMesh picks who should work on it, shows you the plan, then runs it while you watch.
          </p>

          <form
            onSubmit={(e) => { e.preventDefault(); planTask() }}
            className="mt-8 rounded-2xl border border-line bg-white shadow-[0_12px_32px_-18px_rgba(11,90,76,0.45)] transition-colors focus-within:border-brand"
          >
            <label htmlFor="task" className="block px-5 pt-4 text-sm font-semibold">What do you need done?</label>
            <textarea
              id="task"
              ref={taskRef}
              value={goal}
              maxLength={MAX_TASK_LENGTH}
              onChange={(e) => setGoal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
                e.preventDefault()
                planTask()
              }}
              placeholder="Compare our three biggest competitors on pricing and features…"
              rows={3}
              className="block w-full resize-none bg-transparent px-5 py-2 text-base leading-relaxed outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 px-3 pb-3 pl-5">
              <p className="text-[13px] text-muted">You’ll see the plan before anything runs.</p>
              <Button look="primary" type="submit" disabled={!goal.trim()}>Plan this task</Button>
            </div>
          </form>

          <div className="mt-6">
            <p className="text-sm text-muted">Or start with an example:</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {EXAMPLES.map((ex) => (
                <button
                  key={ex.name}
                  type="button"
                  onClick={() => chooseExample(ex)}
                  aria-pressed={goal === ex.task}
                  className="min-h-10 rounded-full border border-line px-4 text-sm font-medium transition-colors
                    hover:border-brand hover:text-brand aria-pressed:border-brand aria-pressed:bg-brand-soft aria-pressed:text-brand-dark"
                >
                  {ex.name}
                </button>
              ))}
            </div>
            <p className="mt-5 text-sm text-muted">
              Prefer to choose the team yourself?{' '}
              <button type="button" onClick={startFromScratch}
                className="rounded font-semibold text-brand underline decoration-brand/40 underline-offset-4 hover:decoration-brand">
                Start from scratch
              </button>
            </p>
          </div>

          {savedWorkflows.length > 0 && (
            <section className="mt-12" aria-labelledby="recent">
              <h2 id="recent" className="text-base font-semibold">Pick up where you left off</h2>
              <ul className="mt-2 divide-y divide-line border-y border-line">
                {savedWorkflows.slice(0, 3).map((wf) => (
                  <li key={wf.id}>
                    <button type="button" onClick={() => loadSavedWorkflow(wf.id)}
                      className="flex w-full items-center justify-between gap-4 rounded px-1 py-3 text-left hover:text-brand">
                      <span className="truncate text-[15px] font-medium">{wf.name}</span>
                      <span className="shrink-0 text-sm text-muted">
                        {wf.graph.nodes.length} {wf.graph.nodes.length === 1 ? 'step' : 'steps'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="self-start rounded-2xl bg-surface p-6 lg:mt-2" aria-live="polite">
          <h2 className="text-base font-semibold">A team that could do this</h2>
          <p className="mt-1.5 mb-6 text-sm leading-relaxed text-muted">“{example.task}”</p>
          <TeamLine members={example.team} />
        </aside>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 py-5 sm:px-6">
          <p className="max-w-[80ch] text-[13px] leading-relaxed text-muted">
            Tasks are processed by AI models from OpenAI, Anthropic and Google, so leave out passwords and confidential data.
            AI can be wrong. Check important facts before you rely on them.
          </p>
          <ReportLink />
        </div>
      </footer>

      {showSaved && <MyWorkflowsPanel onClose={() => setShowSaved(false)} />}
    </div>
  )
}
