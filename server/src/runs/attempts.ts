import type { AttemptHistory } from '../../../shared/types.js'
import { db } from '../db.js'
import { ProblemError } from '../errors.js'
import type { Row } from './state.js'

const size = 6
// Pin the view to the opened result, even when another tab completes a newer run.
// Break ties the same way as the history list and the review scheduler.
const scope = `FROM sessions_v2 WHERE owner=? AND problem=? AND ended IS NOT NULL AND (ended,id)<=(?,?)`
type Finished = Pick<Row, 'duration' | 'remaining' | 'reveals' | 'bookmark'> & {
  ended: number
  result: NonNullable<Row['result']>
  verdict: NonNullable<Row['verdict']>
}

export function attemptHistory(run: Row, page: number): AttemptHistory {
  if (run.ended === null) throw new ProblemError('풀이를 마친 뒤 비교할 수 있습니다.', 409)
  const args = [run.owner, run.problem, run.ended, run.id]
  const stats = db
    .prepare(
      `SELECT count(*) AS total, sum(result='solved') AS solved,
       sum(result='solved' AND instr(reveals,'"hint"')=0) AS withoutHint ` + scope,
    )
    .get(...args) as Pick<AttemptHistory, 'total' | 'solved' | 'withoutHint'>
  const pages = Math.ceil(stats.total / size)
  if (page > pages) throw new ProblemError('해당 풀이 페이지가 없습니다.', 404)
  const offset = (page - 1) * size
  const rows = db
    .prepare(
      'SELECT ended,result,verdict,duration,remaining,reveals,bookmark ' +
        scope +
        ' ORDER BY ended DESC,id DESC LIMIT ? OFFSET ?',
    )
    .all(...args, size, offset) as Finished[]
  const items = rows.map((row, index) => ({
    number: stats.total - offset - index,
    endedAt: row.ended,
    result: row.result,
    verdict: row.verdict,
    usedMs: row.duration * 1000 - row.remaining,
    hint: row.reveals.includes('"hint"'),
    bookmark: !!row.bookmark,
  }))
  return { ...stats, page, pages, items }
}
