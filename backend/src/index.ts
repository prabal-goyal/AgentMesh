import express, { type Request, type Response, type NextFunction } from 'express'
import cors from 'cors'
import 'dotenv/config'
import { classifyError } from './lib/errors.js'
import planRouter from './routes/plan.js'
import executeRouter from './routes/execute.js'

// Surface missing keys at boot rather than on the first request
if (!process.env.OPENAI_API_KEY)     console.warn('⚠️  OPENAI_API_KEY is not set')
if (!process.env.OPENROUTER_API_KEY) console.warn('⚠️  OPENROUTER_API_KEY is not set')
if (!process.env.TAVILY_API_KEY)     console.warn('⚠️  TAVILY_API_KEY is not set — web search disabled')
if (!process.env.DATABASE_URL)       console.warn('⚠️  DATABASE_URL is not set — run logging disabled')

const app = express()
const PORT = process.env.PORT || 3001

// Render puts the app behind a proxy — without this, req.ip (the fallback key
// for the per-IP quotas) is the proxy's address for every request.
app.set('trust proxy', 1)

// Comma-separated, so a new frontend URL needs a config change, not a deploy
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'https://agent-mesh-frontend-six.vercel.app')
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || origin.startsWith('http://localhost:') || ALLOWED_ORIGINS.includes(origin)) {
      callback(null, true)
    } else {
      callback(null, false)
    }
  }
}))
app.use(express.json())

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.use('/api/plan', planRouter)
app.use('/api/execute', executeRouter)

// Express's default handler replies with an HTML page, which the frontend can't
// read. Four parameters are how Express recognises an error handler.
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err)
    return
  }

  // body-parser marks caller mistakes (bad JSON, body too large) with a 4xx
  // status. Provider errors carry a status too, but those are our failure.
  const isBadBody = err instanceof Error && 'type' in err && 'expose' in err && err.expose === true
  if (isBadBody) {
    res.status(400).json({ code: 'invalid_request', error: 'Request body is not valid JSON or is too large' })
    return
  }

  console.error('Request failed:', err)
  res.status(502).json({ code: classifyError(err), error: 'The AI provider request failed. Please try again.' })
})

app.listen(PORT, () => {
  console.log(`Backend running on http://localhost:${PORT}`)
})
