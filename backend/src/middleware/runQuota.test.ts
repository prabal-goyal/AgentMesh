import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { Request, Response, NextFunction } from 'express'
import { clientIp, createQuota } from './runQuota.js'

// Express middleware is awkward to test only because of its req/res/next
// shape. Underneath, this one is a pure counter — so we hand it the smallest
// fakes that satisfy the parts it actually touches.

interface FakeRes {
  statusCode: number | null
  body: unknown
  status: (code: number) => FakeRes
  json: (payload: unknown) => FakeRes
}

function fakeRes(): FakeRes {
  const res: FakeRes = {
    statusCode: null,
    body: null,
    status(code) { res.statusCode = code; return res },
    json(payload) { res.body = payload; return res },
  }
  return res
}

const asReq = (ip?: string, headers: Record<string, string> = {}) =>
  ({ ip, get: (name: string) => headers[name] }) as unknown as Request
const asRes = (res: FakeRes) => res as unknown as Response

// Drives the middleware once and reports whether it passed the request through
function call(mw: ReturnType<typeof createQuota>, ip?: string) {
  const res = fakeRes()
  let passed = false
  const next: NextFunction = () => { passed = true }
  mw(asReq(ip), asRes(res), next)
  return { passed, status: res.statusCode, body: res.body as { error?: string } | null }
}

const HOUR = 60 * 60 * 1000
const newQuota = (maxRequests = 3) =>
  createQuota({ windowMs: HOUR, maxRequests, label: 'test runs per hour', keyOf: clientIp, code: 'visitor_limit' })

describe('createQuota', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('lets requests through while under the limit', () => {
    const quota = newQuota(3)
    for (let i = 0; i < 3; i++) {
      expect(call(quota, 'ip-a').passed, `request ${i + 1} should pass`).toBe(true)
    }
  })

  it('rejects with 429 once the limit is reached', () => {
    const quota = newQuota(3)
    for (let i = 0; i < 3; i++) call(quota, 'ip-a')

    const fourth = call(quota, 'ip-a')
    expect(fourth.passed).toBe(false)
    expect(fourth.status).toBe(429)
    expect(fourth.body?.error).toContain('Quota exceeded')
  })

  it('names the limit and the label in the error', () => {
    const quota = newQuota(1)
    call(quota, 'ip-a')
    expect(call(quota, 'ip-a').body?.error).toContain('1 test runs per hour')
  })

  it('counts each caller separately', () => {
    const quota = newQuota(2)
    call(quota, 'ip-a')
    call(quota, 'ip-a')

    expect(call(quota, 'ip-a').passed).toBe(false)
    expect(call(quota, 'ip-b').passed).toBe(true)
  })

  it('keeps separate budgets for separate quota instances', () => {
    const runs = newQuota(1)
    const plans = newQuota(1)
    call(runs, 'ip-a')

    expect(call(runs, 'ip-a').passed).toBe(false)
    expect(call(plans, 'ip-a').passed).toBe(true)
  })

  it('refills after the window elapses', () => {
    const quota = newQuota(2)
    call(quota, 'ip-a')
    call(quota, 'ip-a')
    expect(call(quota, 'ip-a').passed).toBe(false)

    vi.advanceTimersByTime(HOUR + 1)
    expect(call(quota, 'ip-a').passed).toBe(true)
  })

  it('does not refill early', () => {
    const quota = newQuota(1)
    call(quota, 'ip-a')

    vi.advanceTimersByTime(HOUR - 1000)
    expect(call(quota, 'ip-a').passed).toBe(false)
  })

  it('reports the minutes remaining until the window resets', () => {
    const quota = newQuota(1)
    call(quota, 'ip-a')

    vi.advanceTimersByTime(30 * 60 * 1000)
    expect(call(quota, 'ip-a').body?.error).toContain('30 min')
  })

  it('shares one budget across callers when keyed on a constant', () => {
    const quota = createQuota({
      windowMs: HOUR, maxRequests: 2, label: 'test runs per hour', keyOf: () => 'everyone', code: 'daily_limit',
    })
    call(quota, 'ip-a')
    call(quota, 'ip-b')

    expect(call(quota, 'ip-c').passed).toBe(false)
  })
})

describe('clientIp', () => {
  it('prefers the address Cloudflare reports', () => {
    expect(clientIp(asReq('10.0.0.1', { 'cf-connecting-ip': '203.0.113.7' }))).toBe('203.0.113.7')
  })

  it('falls back to the socket address when there is no proxy', () => {
    expect(clientIp(asReq('127.0.0.1'))).toBe('127.0.0.1')
  })
})
