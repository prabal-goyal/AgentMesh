import { Pool } from 'pg'

// A pool, not a single Client — Express handles many requests concurrently.
// The pool keeps a small set of open connections to Neon and hands one out
// per query, instead of paying a fresh TLS handshake on every request or
// serializing all queries through a single connection.
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // A run waits for its first insert, so an unreachable database must fail fast
  connectionTimeoutMillis: 5_000,
})

// Neon closes idle connections. pg reports that as an 'error' event, and an
// unhandled one would take the whole process down.
pool.on('error', (err) => {
  console.error('⚠️  idle database connection lost —', err.message)
})
