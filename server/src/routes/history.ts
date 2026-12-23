import { Router } from 'express'
import { z } from 'zod'
import type { PracticeSnapshot } from '../../../shared/types.js'
import { dailyProgress } from '../daily.js'
import { db, readSnapshot } from '../db.js'
import { view, type Row } from '../runs/state.js'
import { historySearch, reviewPage } from '../runs/review.js'
import { candidate, catalog } from './problems.js'

const router = Router()
function summary(own: string) {
  return db
    .prepare(
      `SELECT count(*) as total,coalesce(sum(result='solved'),0) as solved,coalesce(sum(points),0) AS points,coalesce(sum(bookmark),0) AS marked
   FROM sessions_v2 WHERE owner=? AND ended IS NOT NULL`,
    )
    .get(own) as PracticeSnapshot['stats']
}

// Keep the picker, timer and saved result in one read transaction. The client
// may supply its last run ID, never an account ID or the answer to a live run.
router.get('/workspace', (req, res) => {
  const owner: string = res.locals.owner
  const review = z.string().uuid().optional().parse(req.query.review)
  const snapshot = readSnapshot<PracticeSnapshot>(() => {
    const active = db.prepare('SELECT * FROM sessions_v2 WHERE owner=? AND ended IS NULL').get(owner) as
      Row | undefined
    const draw = active ? null : candidate(owner)
    const previous =
      review && !active && !draw
        ? (db
            .prepare('SELECT * FROM sessions_v2 WHERE owner=? AND id=? AND ended IS NOT NULL')
            .get(owner, review) as Row | undefined)
        : undefined
    const stats = summary(owner)
    const serverTime = Date.now()
    return {
      active: active ? view(active, serverTime) : null,
      draw,
      review: previous ? view(previous, serverTime) : null,
      book: catalog,
      daily: dailyProgress(owner, serverTime),
      stats,
      serverTime,
    }
  })
  res.json(snapshot)
})
router.get('/active', (_req, res) => {
  const data = db
    .prepare('SELECT * FROM sessions_v2 WHERE owner=? AND ended IS NULL')
    .get(res.locals.owner) as Row | undefined
  res.json({ run: data ? view(data) : null, serverTime: Date.now() })
})
router.get('/', (req, res) => {
  const limit = z.coerce.number().int().min(1).max(200).default(50).parse(req.query.limit)
  const offset = z.coerce.number().int().min(0).max(1_000_000).default(0).parse(req.query.offset)
  const own = res.locals.owner
  const scope = z
    .enum(['all', 'marked', 'review', 'solved', 'shared', 'daily', 'due', 'later', 'mastered'])
    .default('all')
    .parse(req.query.scope)
  const search = z.string().trim().max(80).default('').parse(req.query.q)
  if (scope === 'due' || scope === 'later' || scope === 'mastered') {
    res.json(
      readSnapshot(() => ({
        ...reviewPage(own, scope, search, offset, limit),
        stats: summary(own),
      })),
    )
    return
  }
  const clauses = ['owner=?', 'ended IS NOT NULL']
  const parameters = [own as string]
  if (scope === 'marked') clauses.push('bookmark=1')
  if (scope === 'review') clauses.push("result!='solved'")
  if (scope === 'solved') clauses.push("result='solved'")
  if (scope === 'daily') clauses.push("json_extract(content,'$.studyDay') IS NOT NULL")
  if (scope === 'shared') clauses.push('sharing=1')
  if (search) {
    clauses.push(historySearch)
    parameters.push(search)
  }
  const where = clauses.join(' AND ')
  const page = readSnapshot(() => {
    const rows = db
      .prepare('SELECT * FROM sessions_v2 WHERE ' + where + ' ORDER BY ended DESC,id DESC LIMIT ? OFFSET ?')
      .all(...parameters, limit, offset) as Row[]
    const filtered = db
      .prepare('SELECT count(*) AS count FROM sessions_v2 WHERE ' + where)
      .get(...parameters)?.count
    const stats = summary(own)
    return { runs: rows.map((row) => view(row)), stats, filtered }
  })
  res.json(page)
})
router.get('/export', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM sessions_v2 WHERE owner=? ORDER BY started')
    .all(res.locals.owner) as Row[]
  res
    .attachment('silver-practice.json')
    .json({ format: 2, exported: new Date().toISOString(), runs: rows.map((row) => view(row)) })
})

export default router
