import { Router } from 'express'
import { DateTime } from 'luxon'
import { db } from '../db.js'
import { timezone } from '../config.js'
import { ProblemError } from '../errors.js'
import { sendDiscord } from '../utils/discord.js'
const router = Router()
export function monday(input?: unknown) {
  if (input != null && (typeof input !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(input)))
    throw new ProblemError('조회할 날짜를 확인하세요.')
  const date =
    typeof input === 'string'
      ? DateTime.fromISO(input, { zone: timezone })
      : DateTime.now().setZone(timezone)
  if (!date.isValid) throw new ProblemError('올바른 날짜가 아닙니다.')
  return date.startOf('week')
}
export function board(start: DateTime, viewer: string) {
  const rows = db
    .prepare(
      `WITH ranked AS (
  SELECT owner,name,problem,points,duration,remaining,ended,verdict,
   row_number() OVER (PARTITION BY owner,problem ORDER BY ended,id) AS accepted
  FROM sessions_v2 WHERE ended>=? AND ended<? AND sharing=1 AND result='solved'
 )
 SELECT owner,count(*) AS count,sum(points) AS points,
    round(avg(duration-remaining/1000.0)) AS average,sum(verdict='manual') AS manual,
    (SELECT name FROM ranked b WHERE b.owner=a.owner ORDER BY ended DESC LIMIT 1) AS name
 FROM ranked a WHERE accepted=1 GROUP BY owner ORDER BY points DESC,count DESC,average,owner LIMIT 100`,
    )
    .all(start.toMillis(), start.plus({ weeks: 1 }).toMillis()) as {
    owner: string
    count: number
    points: number
    average: number
    manual: number
    name: string
  }[]
  const entries = rows.map(({ owner, ...meta }) => ({ ...meta, mine: owner === viewer }))
  return { weekStart: start.toISODate(), entries, mine: entries.some((e) => e.mine) }
}
router.get('/', (req, res) => res.json(board(monday(req.query.weekStart), res.locals.owner)))
export async function postWeeklyDiscordSummary(start: DateTime) {
  const latest = board(start, '')
  if (!latest.entries.length) return
  const lines = latest.entries
    .slice(0, 10)
    .map((entry, i) => i + 1 + '. ' + entry.name + ' · ' + entry.count + '문제 · ' + entry.points + '점')
  await sendDiscord(['실랜디 · ' + latest.weekStart + ' 주간 연습 순위', ...lines].join('\n'))
}
export default router
