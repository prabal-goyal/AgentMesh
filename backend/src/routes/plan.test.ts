import { describe, it, expect } from 'vitest'
import { isRunnablePlan, normalizePlan, type Plan } from './plan.js'

const node = (id: string, over: object = {}) => ({
  id, type: 'writer', label: `Node ${id}`, systemPrompt: 'Write.', model: 'openai/gpt-6-luna', ...over,
})

function accepts(plan: unknown): boolean {
  normalizePlan(plan as Plan)
  return isRunnablePlan(plan as Plan)
}

describe('plan checks', () => {
  it('accepts a valid plan', () => {
    expect(accepts({ nodes: [node('1'), node('2')], edges: [{ source: '1', target: '2' }] })).toBe(true)
  })

  it('repairs a missing model, missing edges and null optional fields', () => {
    expect(accepts({ nodes: [node('1', { model: undefined, condition: null })] })).toBe(true)
    expect(accepts({
      nodes: [node('1'), node('2')],
      edges: [{ source: '1', target: '2', sourceHandle: null }],
    })).toBe(true)
  })

  it.each([
    ['no nodes field', {}],
    ['an empty graph', { nodes: [], edges: [] }],
    ['a null node', { nodes: [null], edges: [] }],
    ['an unknown node type', { nodes: [node('1', { type: 'wizard' })], edges: [] }],
    ['a model outside the allowlist', { nodes: [node('1', { model: 'x/y' })], edges: [] }],
    ['an edge to a missing node', { nodes: [node('1')], edges: [{ source: '1', target: '9' }] }],
    ['a cycle', { nodes: [node('1'), node('2')], edges: [{ source: '1', target: '2' }, { source: '2', target: '1' }] }],
  ])('rejects %s', (_name, plan) => {
    expect(accepts(plan)).toBe(false)
  })
})
