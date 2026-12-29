import { describe, it, expect } from 'vitest'
import { ApiError, describeError, errorFromResponse } from './errors'
import { parseCondition, formatCondition } from './condition'
import { findFinalStep, findInputSteps, findProblem, planToGraph, wouldCreateLoop } from './graph'
import { splitOutput, stripMarkdown, formatDuration } from './output'
import type { WorkflowNode, WorkflowNodeData } from '../types/workflow'

const step = (id: string, data: Partial<WorkflowNodeData> = {}): WorkflowNode => ({
  id, position: { x: 0, y: 0 },
  data: { label: `Step ${id}`, nodeType: 'writer', model: 'm', systemPrompt: 'Write.', status: 'idle', ...data },
})

describe('errors', () => {
  it('uses the code from the server and says when to come back', async () => {
    const res = new Response('{"code":"visitor_limit","retryInMinutes":42}', { status: 429 })
    expect(describeError(await errorFromResponse(res)).detail).toContain('42 minutes')
  })

  it('treats a proxy error page as the server not being up yet', async () => {
    const res = new Response('<html>Bad gateway</html>', { status: 502 })
    expect((await errorFromResponse(res)).code).toBe('unreachable')
  })

  it('never shows an unknown server message', async () => {
    const res = new Response('{"code":"nope","error":"pg: relation missing"}', { status: 500 })
    const { title, detail } = describeError(await errorFromResponse(res))
    expect(title + detail).not.toContain('pg')
  })

  it('rounds long waits to hours', () => {
    expect(describeError(new ApiError('daily_limit', 190)).detail).toContain('about 4 hours')
  })
})

describe('condition', () => {
  it.each(['contains:approved', 'not-contains:not ready'])('round-trips %s', (raw) => {
    expect(formatCondition(parseCondition(raw))).toBe(raw)
  })
})

describe('graph', () => {
  const links = [{ source: 'a', target: 'b' }, { source: 'b', target: 'c' }]

  it('spots connections that would loop', () => {
    expect(wouldCreateLoop(links, { source: 'c', target: 'a' })).toBe(true)
    expect(wouldCreateLoop(links, { source: 'a', target: 'a' })).toBe(true)
    expect(wouldCreateLoop(links, { source: 'a', target: 'c' })).toBe(false)
  })

  it('stacks steps that run together and puts later steps to the right', () => {
    const node = (id: string) => ({ id, type: 'writer', label: id, systemPrompt: '', model: 'm' })
    const { nodes } = planToGraph({
      nodes: [node('a'), node('b'), node('c')],
      edges: [{ source: 'a', target: 'c' }, { source: 'b', target: 'c' }],
    })
    const [a, b, c] = nodes.map((n) => n.position)
    expect(a.x).toBe(b.x)
    expect(a.y).not.toBe(b.y)
    expect(c.x).toBeGreaterThan(a.x)
  })

  it('names the first thing to fix', () => {
    expect(findProblem('', [])).toContain('step')
    expect(findProblem('', [step('a')])).toContain('task')
    expect(findProblem('go', [step('a', { systemPrompt: ' ' })])).toContain('Step a')
    expect(findProblem('go', [step('a', { nodeType: 'conditional', condition: 'contains:' })])).toContain('word')
    expect(findProblem('go', [step('a')])).toBeNull()
  })

  it('picks the end of the chain as the result, whatever order steps were added', () => {
    const done = { status: 'done', output: 'x' } as const
    const nodes = [step('c', done), step('a', done), step('b', done)]
    expect(findFinalStep(nodes, links)?.id).toBe('c')
  })

  it('falls back to the last step that finished', () => {
    const nodes = [step('a', { status: 'done', output: 'x' }), step('b', { status: 'error' })]
    expect(findFinalStep(nodes, links)?.id).toBe('a')
  })
})

describe('findInputSteps', () => {
  it('reads the judged work through a decision, on the answer it gave', () => {
    const nodes = [
      step('draft', { status: 'done', output: 'the draft' }),
      step('check', { status: 'done', nodeType: 'conditional', output: 'Branch taken: YES' }),
      step('publish'), step('rewrite'),
    ]
    const edges = [
      { id: '1', source: 'draft', target: 'check' },
      { id: '2', source: 'check', target: 'publish', sourceHandle: 'yes' },
      { id: '3', source: 'check', target: 'rewrite', sourceHandle: 'no' },
    ]
    expect(findInputSteps('publish', nodes, edges).map((n) => n.id)).toEqual(['draft'])
    expect(findInputSteps('rewrite', nodes, edges)).toEqual([])
  })
})

describe('output', () => {
  it('separates searches from the answer', () => {
    expect(splitOutput('🔍 Searching: "crm pricing"\n\n🔍 Searching…\n\nHere it is.'))
      .toEqual({ searches: ['crm pricing'], text: 'Here it is.' })
  })

  it('formats durations', () => {
    expect(formatDuration(200)).toBe('1 sec')
    expect(formatDuration(95_000)).toBe('1 min 35 sec')
  })
})

describe('stripMarkdown', () => {
  it('leaves readable text while an answer is still being written', () => {
    expect(stripMarkdown('## Pick\n\n**Linear** is best\n\n| Tool | Price |\n|---|---|\n- `fast`')).toBe(
      'Pick\nLinear is best\nTool  Price\n- fast'
    )
  })
})
