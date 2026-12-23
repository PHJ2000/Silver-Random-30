import { DateTime } from 'luxon'
import type { ReviewPlan, ReviewStep, StudyStage } from '../../../shared/types.js'
import { timezone } from '../config.js'
import { studyDate } from '../daily.js'
import { db } from '../db.js'
import { view, type Row } from './state.js'

type Attempt = Pick<Row, 'id' | 'problem' | 'bookmark' | 'result' | 'reveals'> & { ended: number }
const intervals = [1, 3, 7] as const

// Replay completed attempts in order. A bookmark correction, data restore or
// different server time zone then needs no separate schedule to repair.
export function planReviews(attempts: Iterable<Attempt>, now: number): ReviewPlan {
  const today = studyDate(now)
  const pending = new Map<number, ReviewStep>()
  let until = -Infinity
  let day: DateTime
  for (const row of attempts) {
    if (!row.result) continue
    const cause =
      row.result !== 'solved'
        ? row.result
        : row.bookmark
          ? 'marked'
          : row.reveals.includes('"hint"')
            ? 'hint'
            : null
    const previous = pending.get(row.problem)
    if (!cause && !previous) continue
    // Advance by calendar days, even across a daylight saving transition.
    if (row.ended >= until) {
      day = DateTime.fromMillis(row.ended, { zone: timezone }).startOf('day')
      until = day.plus({ days: 1 }).toMillis()
    }
    const date = day!.toISODate()!
    if (cause) {
      pending.set(row.problem, { id: row.id, due: date, passes: 0, cause, stage: 'due' })
    } else if (previous) {
      previous.id = row.id
      if (previous.due && date >= previous.due) {
        const interval = intervals[previous.passes]
        previous.passes++
        previous.due = interval ? day!.plus({ days: interval }).toISODate() : null
      }
    }
  }
  const counts = { due: 0, later: 0, mastered: 0 }
  const items = Array.from(pending.values())
  for (const step of items) {
    step.stage = step.due === null ? 'mastered' : step.due <= today ? 'due' : 'later'
    counts[step.stage]++
  }
  items.sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '') || a.id.localeCompare(b.id))
  return { today, counts, items }
}

// Use the same read snapshot as the history totals and page. Only load notes
// and exercise contents for the requested page, never an in-progress answer.
export function reviewPage(
  owner: string,
  stage: StudyStage,
  search: string,
  offset: number,
  limit: number,
) {
  const attempts = db
    .prepare(
      `SELECT id,problem,bookmark,result,reveals,ended FROM sessions_v2
      WHERE owner=? AND ended IS NOT NULL ORDER BY ended,started,rowid`,
    )
    .iterate(owner)
  const plan = planReviews(attempts as unknown as Iterable<Attempt>, Date.now())
  const eligible = plan.items.filter((item) => item.stage === stage)
  const filtered = search ? matching(owner, eligible, search) : eligible
  plan.items = filtered.slice(offset, offset + limit)
  const query = db.prepare('SELECT * FROM sessions_v2 WHERE owner=? AND id=? AND ended IS NOT NULL')
  const runs = plan.items.map(({ id }) => view(query.get(owner, id) as Row))
  return { runs, filtered: filtered.length, plan }
}

export const historySearch = `instr(lower(json_extract(content,'$.titleKo') || ' ' || abs(problem) || ' ' || notes),lower(?))>0`

function matching(owner: string, items: ReviewStep[], term: string) {
  const ids = new Set(
    db
      .prepare('SELECT id FROM sessions_v2 WHERE owner=? AND ended IS NOT NULL AND ' + historySearch)
      .all(owner, term)
      .map((row) => row.id),
  )
  return items.filter(({ id }) => ids.has(id))
}
