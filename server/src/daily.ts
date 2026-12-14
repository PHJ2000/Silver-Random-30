import { DateTime } from 'luxon'
import { randomUUID } from 'node:crypto'
import type { Daily, Draw, Problem, RunResult } from '../../shared/types.js'
import { timezone } from './config.js'
import { db, atomic } from './db.js'
import { ProblemError } from './errors.js'
import { book, fromBook } from './workbook.js'

// Index by the server's local calendar day. UTC midnight here is a day number,
// not the instant at which the challenge begins (some days have 23 or 25 hours).
export function studyDate(now: number) {
  return DateTime.fromMillis(now, { zone: timezone }).toISODate()!
}
export function rotation(day: string) {
  const serial = Date.parse(day + 'T00:00:00Z') / 86_400_000
  return -1 - (((serial % book.length) + book.length) % book.length)
}

function saved(day: string) {
  return db.prepare('SELECT content,expected FROM study_inputs WHERE day=?').get(day) as
    { content: string; expected: string } | undefined
}

export function dailyProgress(owner: string, now: number): Daily {
  const day = studyDate(now)
  const today = DateTime.fromISO(day, { zone: 'utc' })
  const dates = Array.from({ length: 7 }, (_, i) => today.minus({ days: 6 - i }).toISODate()!)
  const rows = db
    .prepare(
      `SELECT json_extract(content,'$.studyDay') AS day,result FROM sessions_v2
     WHERE owner=? AND json_extract(content,'$.studyDay') BETWEEN ? AND ?`,
    )
    .all(owner, dates[0], day) as { day: string; result: RunResult | null }[]
  const stored = saved(day)
  const problem = stored ? (JSON.parse(stored.content) as Problem) : undefined
  return {
    day,
    nextDayAt: DateTime.fromMillis(now, { zone: timezone }).plus({ days: 1 }).startOf('day').toMillis(),
    title: problem?.titleKo ?? book[-rotation(day) - 1].title,
    days: dates.map((day) => {
      const row = rows.find((r) => r.day === day)
      return { day, result: row ? (row.result ?? 'active') : null }
    }),
  }
}

// Draws are private. Only the exercise and the server's expected output are
// common to all participants. Commit both before another request can start.
export function dailyDraw(owner: string, day: string, previous: string | null): Draw {
  return atomic(() => {
    const now = Date.now()
    if (day !== studyDate(now))
      throw new ProblemError('날짜가 바뀌었습니다. 오늘의 문제를 다시 선택하세요.', 409)
    if (db.prepare('SELECT 1 FROM sessions_v2 WHERE owner=? AND ended IS NULL').get(owner))
      throw new ProblemError('현재 풀이를 마친 뒤 공통 문제를 선택하세요.', 409)
    if (
      db
        .prepare("SELECT 1 FROM sessions_v2 WHERE owner=? AND json_extract(content,'$.studyDay')=?")
        .get(owner, day)
    )
      throw new ProblemError('오늘의 공통 문제를 이미 마쳤습니다. 복습 노트에서 다시 풀어 보세요.', 409)
    const current = db.prepare('SELECT token,content FROM candidates WHERE owner=?').get(owner) as
      { token: string; content: string } | undefined
    if (current) {
      const problem = JSON.parse(current.content) as Problem
      if (problem.studyDay === day) return { token: current.token, problem, totalCount: 1, repeated: false }
    }
    if ((current?.token ?? null) !== previous)
      throw new ProblemError('다른 창에서 선택한 문제가 있습니다. 확인 후 다시 시도하세요.', 409)
    let common = saved(day)
    if (!common) {
      const { problem, expected } = fromBook(rotation(day))
      common = { content: JSON.stringify({ ...problem, studyDay: day }), expected }
      db.prepare('INSERT INTO study_inputs(day,content,expected) VALUES(?,?,?)').run(
        day,
        common.content,
        common.expected,
      )
    }
    const token = randomUUID()
    db.prepare(
      'INSERT OR REPLACE INTO candidates(owner,token,content,expected,created,total,repeated) VALUES(?,?,?,?,?,1,0)',
    ).run(owner, token, common.content, common.expected, now)
    return { token, problem: JSON.parse(common.content) as Problem, totalCount: 1, repeated: false }
  })
}
