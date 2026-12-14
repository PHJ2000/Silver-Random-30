import { dailyDraw } from '../daily.js'
import { randomInt, randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import type { Problem } from '../../../shared/types.js'
import { boj, filters, sampleRandomProblem } from '../utils/solvedAc.js'
import { book, fromBook } from '../workbook.js'
import { db } from '../db.js'
import { ProblemError } from '../errors.js'

const router = Router()
const payload = z.object({
  source: z.enum(['manual', 'solved.ac', 'workbook']),
  ids: z.array(z.number().int().min(-book.length).max(999999)).max(100).default([]),
  recent: z.array(z.number().int()).max(200).default([]),
  filters: filters.default(filters.parse({})),
})
function choose(ids: number[], recent: number[]) {
  const remaining = ids.filter((id) => !recent.includes(id))
  const candidates = remaining.length ? remaining : ids
  return { id: candidates[randomInt(candidates.length)], repeated: !remaining.length }
}
export function candidate(owner: string) {
  const row = db.prepare('SELECT * FROM candidates WHERE owner=?').get(owner)
  if (!row) return null
  return {
    token: row.token as string,
    problem: JSON.parse(String(row.content)) as Problem,
    totalCount: Number(row.total),
    repeated: !!row.repeated,
  }
}
router.get('/current', (_req, res) => res.json({ draw: candidate(res.locals.owner) }))
export const catalog = book.map((e, i) => ({ problemId: -1 - i, titleKo: e.title, tier: e.tier }))
router.get('/book', (_req, res) => res.json({ items: catalog }))
const daily = z
  .object({
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    previous: z.string().uuid().nullable(),
  })
  .strict()
router.post('/daily', (req, res) => {
  const { day, previous } = daily.parse(req.body)
  res.json(dailyDraw(res.locals.owner, day, previous))
})
router.post('/random', async (req, res) => {
  const options = payload.parse(req.body)
  const { owner } = res.locals
  const before = candidate(owner)?.token
  const available = () => {
    if (db.prepare('SELECT 1 FROM sessions_v2 WHERE owner=? AND ended IS NULL').get(owner))
      throw new ProblemError('현재 풀이를 마친 뒤 새 문제를 선택하세요.', 409)
    if (candidate(owner)?.token !== before)
      throw new ProblemError('다른 창에서 다음 문제를 선택했습니다. 다시 확인하세요.', 409)
  }
  available()
  let expected: string | null = null
  let problem: Problem,
    total = 1,
    repeated = false
  if (options.source === 'solved.ac') {
    const picked = await sampleRandomProblem(options.filters, options.recent)
    problem = picked.problem
    total = picked.totalCount
  } else {
    const ids = options.ids.length
      ? [...new Set(options.ids)]
      : options.source === 'workbook'
        ? book.map((_, i) => -i - 1)
        : []
    if (!ids.length || ids.some((id) => (options.source === 'workbook' ? id >= 0 : id < 1)))
      throw new ProblemError('문제 번호를 확인하세요.')
    const selected = choose(ids, options.recent)
    total = ids.length
    repeated = selected.repeated
    if (options.source === 'workbook') {
      const item = fromBook(selected.id)
      problem = item.problem
      expected = item.expected
    } else {
      problem = {
        source: 'manual',
        problemId: selected.id,
        titleKo: '백준 ' + selected.id + '번',
        tags: [],
        bojUrl: boj(selected.id),
      }
    }
  }
  available()
  const token = randomUUID()
  db.prepare(
    'INSERT OR REPLACE INTO candidates(owner,token,content,expected,created,total,repeated) VALUES(?,?,?,?,?,?,?)',
  ).run(owner, token, JSON.stringify(problem), expected, Date.now(), total, Number(repeated))
  res.json({ token, problem, totalCount: total, repeated })
})
export default router
