import { describe, it, expect, vi, beforeEach } from 'vitest'
import { streamExecuteWorkflow, type EdgeInput, type NodeInput, type StreamEvent } from './executor.js'

// Whole workflows run through the engine with a fake model that answers with
// its own system prompt, so a step's "work" is whatever its prompt says.
const prompts = vi.hoisted(() => ({ byStep: new Map<string, string>() }))

vi.mock('./openrouter.js', () => ({
  resolveModel: (model: string) => ({
    model,
    client: { chat: { completions: { create: async ({ messages }: { messages: { content: string }[] }) => {
      const [system, user] = messages.map((m) => m.content)
      prompts.byStep.set(system, user)
      return (async function* () {
        yield { choices: [{ delta: { content: system }, finish_reason: 'stop' }] }
      })()
    } } } },
  }),
}))

const step = (id: string, answer: string): NodeInput => ({
  id, label: id, model: 'openai/fake', systemPrompt: answer, nodeType: 'writer',
})
const decision = (id: string, condition: string): NodeInput => ({
  id, label: id, model: '', systemPrompt: '', nodeType: 'conditional', condition,
})

async function run(nodes: NodeInput[], edges: EdgeInput[]) {
  const events: StreamEvent[] = []
  await streamExecuteWorkflow(nodes, edges, 'the goal', (event) => events.push(event))
  const idsOf = (type: StreamEvent['type']) =>
    events.flatMap((e) => (e.type === type && 'nodeId' in e && e.nodeId ? [e.nodeId] : [])).sort()
  return { done: idsOf('node_done'), skipped: idsOf('node_skipped') }
}

beforeEach(() => prompts.byStep.clear())

describe('branching workflows', () => {
  it('runs a step that one branch reaches directly and the other through a detour', async () => {
    // Decision -yes-> Polish -> Publish, and Decision -no-> Publish
    const { done, skipped } = await run(
      [step('Draft', 'approved'), decision('Good?', 'contains:approved'), step('Polish', 'polished'), step('Publish', 'published')],
      [
        { source: 'Draft', target: 'Good?' },
        { source: 'Good?', target: 'Polish', sourceHandle: 'yes' },
        { source: 'Good?', target: 'Publish', sourceHandle: 'no' },
        { source: 'Polish', target: 'Publish' },
      ]
    )
    expect(done).toEqual(['Draft', 'Good?', 'Polish', 'Publish'])
    expect(skipped).toEqual([])
    // Only from the path taken: the draft itself reached Publish on the dead one
    expect(prompts.byStep.get('published')).toContain('polished')
    expect(prompts.byStep.get('published')).not.toContain('approved')
  })

  it('skips everything on the branch not taken, however long it is', async () => {
    const { done, skipped } = await run(
      [step('Draft', 'rejected'), decision('Good?', 'contains:approved'), step('A', 'a'), step('B', 'b'), step('Fix', 'fixed')],
      [
        { source: 'Draft', target: 'Good?' },
        { source: 'Good?', target: 'A', sourceHandle: 'yes' },
        { source: 'A', target: 'B' },
        { source: 'Good?', target: 'Fix', sourceHandle: 'no' },
      ]
    )
    expect(done).toEqual(['Draft', 'Fix', 'Good?'])
    expect(skipped).toEqual(['A', 'B'])
  })

  it('skips a decision, and both its branches, when it sits on a dead branch', async () => {
    const { skipped } = await run(
      [step('Draft', 'rejected'), decision('Outer', 'contains:approved'), decision('Inner', ''), step('A', 'a'), step('B', 'b')],
      [
        { source: 'Draft', target: 'Outer' },
        { source: 'Outer', target: 'Inner', sourceHandle: 'yes' },
        { source: 'Inner', target: 'A', sourceHandle: 'yes' },
        { source: 'Inner', target: 'B', sourceHandle: 'no' },
      ]
    )
    expect(skipped).toEqual(['A', 'B', 'Inner'])
  })

  it('hands the judged work, not the word yes, to the step after a decision', async () => {
    await run(
      [step('Draft', 'approved: the full draft'), decision('Good?', 'contains:approved'), step('Publish', 'published')],
      [{ source: 'Draft', target: 'Good?' }, { source: 'Good?', target: 'Publish', sourceHandle: 'yes' }]
    )
    expect(prompts.byStep.get('published')).toContain('the full draft')
  })
})
