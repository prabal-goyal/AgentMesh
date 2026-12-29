export interface ErrorText {
  title:  string
  detail: string
}

const ERROR_TEXT = {
  visitor_limit: {
    title:  'You’ve reached the hourly limit',
    detail: 'This free demo limits how much each visitor can run per hour.',
  },
  daily_limit: {
    title:  'Today’s free runs are used up',
    detail: 'This demo shares a daily allowance between all visitors.',
  },
  invalid_request: {
    title:  'This workflow can’t run yet',
    detail: 'Check that every step has a name and instructions, and that none are extremely long.',
  },
  plan_failed: {
    title:  'We couldn’t turn that into a plan',
    detail: 'Try again, or say more about the result you want, such as “a one-page summary”.',
  },
  ai_unavailable: {
    title:  'This AI model isn’t available right now',
    detail: 'The problem is on our side. Try a different model for this step, or come back later.',
  },
  ai_busy: {
    title:  'The AI service is busy',
    detail: 'This usually clears within a minute. Your work is still here, so try again shortly.',
  },
  ai_stalled: {
    title:  'The AI stopped responding',
    detail: 'It went quiet partway through its answer. Running it again usually works.',
  },
  answer_too_long: {
    title:  'The answer ran out of room',
    detail: 'Ask for something shorter or more specific in this step’s instructions.',
  },
  search_failed: {
    title:  'Web search isn’t working right now',
    detail: 'Try again in a minute, or use a Writer step that doesn’t need the web.',
  },
  offline: {
    title:  'You’re offline',
    detail: 'Reconnect to the internet and try again. Your work is still here.',
  },
  unreachable: {
    title:  'We can’t reach AgentMesh',
    detail: 'The server may still be starting up. Wait a few seconds, then try again.',
  },
  interrupted: {
    title:  'The connection dropped during the run',
    detail: 'Results from finished steps are still here. Run it again to get the full result.',
  },
  unexpected: {
    title:  'Something went wrong on our side',
    detail: 'Try again. If it keeps happening, use “Report a problem” to tell us.',
  },
} satisfies Record<string, ErrorText>

export type ErrorCode = keyof typeof ERROR_TEXT

export class ApiError extends Error {
  readonly code: ErrorCode
  readonly retryInMinutes?: number

  constructor(code: ErrorCode, retryInMinutes?: number) {
    super(code)
    this.name = 'ApiError'
    this.code = code
    this.retryInMinutes = retryInMinutes
  }
}

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && Object.hasOwn(ERROR_TEXT, value)
}

export function toErrorCode(value: unknown): ErrorCode {
  return isErrorCode(value) ? value : 'unexpected'
}

function codeForStatus(status: number): ErrorCode {
  if (status === 429) return 'visitor_limit'
  if (status === 400 || status === 413) return 'invalid_request'
  // A gateway answering for the backend means the backend isn't up yet
  if (status === 502 || status === 503 || status === 504) return 'unreachable'
  return 'unexpected'
}

export async function errorFromResponse(res: Response): Promise<ApiError> {
  // Not JSON when a proxy answered instead of our server
  const body: unknown = await res.json().catch(() => null)
  const { code, retryInMinutes } = (body ?? {}) as { code?: unknown; retryInMinutes?: unknown }

  return new ApiError(
    isErrorCode(code) ? code : codeForStatus(res.status),
    typeof retryInMinutes === 'number' ? retryInMinutes : undefined,
  )
}

function formatWait(minutes: number): string {
  if (minutes < 60) return minutes === 1 ? '1 minute' : `${minutes} minutes`
  const hours = Math.ceil(minutes / 60)
  return hours === 1 ? 'about an hour' : `about ${hours} hours`
}

export function describeError(err: unknown): ErrorText {
  if (err instanceof ApiError) {
    const text = ERROR_TEXT[err.code]
    if (err.retryInMinutes === undefined) return text
    return { ...text, detail: `${text.detail} You can run again in ${formatWait(err.retryInMinutes)}.` }
  }

  // fetch() rejects with a TypeError when no response arrived at all
  if (err instanceof TypeError) return navigator.onLine ? ERROR_TEXT.unreachable : ERROR_TEXT.offline
  return ERROR_TEXT.unexpected
}
