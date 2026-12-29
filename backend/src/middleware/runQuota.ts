import type { Request, Response, NextFunction } from 'express'
import type { ErrorCode } from '../lib/errors.js'

// The app is public, so these quotas are what stands between a stranger and our
// provider keys. In-memory: counters reset when Render restarts or spins down
// the instance, and would count separately across multiple instances. The hard
// limit on spend is therefore the credit cap set on the provider keys.
interface QuotaOptions {
  windowMs:    number
  maxRequests: number
  label:       string  // used in the 429 message, e.g. 'workflow runs per hour'
  keyOf:       (req: Request) => string
  code:        ErrorCode
}

export function createQuota({ windowMs, maxRequests, label, keyOf, code }: QuotaOptions) {
  const usage = new Map<string, { count: number; resetAt: number }>()

  // Sweep expired entries so the map doesn't grow forever.
  // unref() so this timer alone never keeps the process alive — without it a
  // test run (or any short-lived import of this module) hangs waiting on it.
  const sweep = setInterval(() => {
    const now = Date.now()
    for (const [key, entry] of usage) {
      if (now > entry.resetAt) usage.delete(key)
    }
  }, windowMs)
  sweep.unref()

  return function quota(req: Request, res: Response, next: NextFunction) {
    const key = keyOf(req)
    const now = Date.now()
    const entry = usage.get(key)

    if (!entry || now > entry.resetAt) {
      usage.set(key, { count: 1, resetAt: now + windowMs })
      next()
      return
    }

    if (entry.count >= maxRequests) {
      const minutesLeft = Math.ceil((entry.resetAt - now) / 60_000)
      res.status(429).json({
        code,
        retryInMinutes: minutesLeft,
        error: `Quota exceeded — ${maxRequests} ${label}. Try again in ${minutesLeft} min.`,
      })
      return
    }

    entry.count += 1
    next()
  }
}

// Render sits behind Cloudflare, which overwrites CF-Connecting-IP with the real
// caller. X-Forwarded-For is only appended to there, so a client can forge it.
export function clientIp(req: Request): string {
  return req.get('cf-connecting-ip') ?? req.ip ?? 'unknown'
}

const everyone = () => 'everyone'

const HOUR = 60 * 60 * 1000
const DAY  = 24 * HOUR

// Runs are the expensive path (up to three provider calls per research node),
// so they get the tighter budget. The per-IP quota goes first so that a caller
// who is already blocked doesn't also use up the shared daily allowance.
export const runQuota = [
  createQuota({ windowMs: HOUR, maxRequests: 20,  label: 'workflow runs per hour', keyOf: clientIp, code: 'visitor_limit' }),
  createQuota({ windowMs: DAY,  maxRequests: 100, label: 'workflow runs per day across all visitors', keyOf: everyone, code: 'daily_limit' }),
]

// Planning is a single small gpt-6-luna call and is cached by goal string,
// so it can afford a looser cap.
export const planQuota = [
  createQuota({ windowMs: HOUR, maxRequests: 40,  label: 'plan requests per hour', keyOf: clientIp, code: 'visitor_limit' }),
  createQuota({ windowMs: DAY,  maxRequests: 500, label: 'plan requests per day across all visitors', keyOf: everyone, code: 'daily_limit' }),
]
