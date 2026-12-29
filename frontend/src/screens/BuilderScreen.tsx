import { useWorkflowStore }   from '../store/workflowStore'
import { useWorkflowRun }     from '../hooks/useWorkflowRun'
import { Canvas }             from '../components/Canvas'
import { NodeConfigPanel }    from '../components/NodeConfigPanel'
import { RunProgress }        from '../components/RunProgress'
import { SaveWorkflowButton } from '../components/SaveWorkflowButton'
import { AppHeader, Button, ErrorNotice, FIELD_CLASS, RoleBadge } from '../components/ui'
import { findProblem }        from '../lib/graph'
import { ROLES, ROLE_TYPES }  from '../lib/roles'

// The backend accepts longer text, but past this a task is really a document
const MAX_TASK_LENGTH = 2_000

export function BuilderScreen() {
  const nodes               = useWorkflowStore((s) => s.nodes)
  const goal                = useWorkflowStore((s) => s.goal)
  const executing           = useWorkflowStore((s) => s.executing)
  const selectedNodeId      = useWorkflowStore((s) => s.selectedNodeId)
  const currentWorkflowName = useWorkflowStore((s) => s.currentWorkflowName)
  const setGoal             = useWorkflowStore((s) => s.setGoal)
  const setScreen           = useWorkflowStore((s) => s.setScreen)
  const addNode             = useWorkflowStore((s) => s.addNode)

  const { run, stop, error } = useWorkflowRun()
  const problem  = findProblem(goal, nodes)
  const hasRun   = nodes.some((n) => n.data.status !== 'idle')

  return (
    <div className="flex min-h-screen flex-col bg-white md:h-screen">
      <AppHeader onHome={() => setScreen('home')}>
        <p className="hidden min-w-0 flex-1 truncate border-l border-line pl-3 text-sm text-muted sm:block">
          {currentWorkflowName ?? 'Unsaved workflow'}
        </p>
        <div className="ml-auto flex items-center gap-2">
          {executing ? (
            <Button look="danger" onClick={stop}>Stop</Button>
          ) : (
            <>
              <SaveWorkflowButton />
              {hasRun && <Button onClick={() => setScreen('results')}>See results</Button>}
              <Button look="primary" onClick={run} disabled={problem !== null} aria-describedby="run-problem">
                {hasRun ? 'Run again' : 'Run'}
              </Button>
            </>
          )}
        </div>
      </AppHeader>

      <div className="flex flex-1 flex-col md:min-h-0 md:flex-row">
        <div className="flex shrink-0 flex-col gap-6 border-line p-5 md:w-[320px] md:overflow-y-auto md:border-r">
          {error && <ErrorNotice error={error} />}

          {executing ? <RunProgress /> : (
            <>
              <div>
                <label htmlFor="goal" className="text-base font-semibold">The task</label>
                <textarea
                  id="goal"
                  value={goal}
                  maxLength={MAX_TASK_LENGTH}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="What should this team deliver?"
                  rows={5}
                  className={`${FIELD_CLASS} mt-2 resize-y leading-relaxed`}
                />
                <p id="run-problem" className="mt-2 text-[13px] leading-relaxed text-muted" aria-live="polite">
                  {problem ? `Before you run: ${problem}` : 'Ready to run. Select a step to change what it does.'}
                </p>
              </div>

              <div>
                <h2 className="text-base font-semibold">Add a step</h2>
                <ul className="mt-2 -mx-2">
                  {ROLE_TYPES.map((type) => (
                    <li key={type}>
                      <button type="button" onClick={() => addNode(type)}
                        className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-surface">
                        <RoleBadge type={type} />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold">{ROLES[type].name}</span>
                          <span className="block text-[13px] leading-snug text-muted">{ROLES[type].does}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>

        <main className="relative h-[60vh] flex-1 border-t border-line md:h-auto md:border-t-0">
          <Canvas />
          {nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6 text-center">
              <div className="max-w-xs">
                <p className="text-xl font-bold tracking-tight">Build your own team</p>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">
                  Add a step to begin. Then drag from the dot on one step to the dot on the next to pass work along.
                </p>
              </div>
            </div>
          )}
        </main>

        {selectedNodeId && !executing && <NodeConfigPanel key={selectedNodeId} />}
      </div>
    </div>
  )
}
