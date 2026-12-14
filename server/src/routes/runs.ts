import { dailyProgress, studyDate } from '../daily.js'
import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { candidate, catalog } from './problems.js'
import type { PracticeSnapshot, Problem, Reveal, Run, RunResult, Verdict } from '../../../shared/types.js'
import { db, atomic } from '../db.js'
import { ProblemError } from '../errors.js'
import { sendDiscord, hasDiscord } from '../utils/discord.js'
import { book, normalize } from '../workbook.js'
import { calculateRunPoints } from '../utils/scoring.js'
import { handle } from '../utils/solvedAc.js'
import { fetchUserProblemProgress } from '../utils/progress.js'

const router = Router()
type Row = {
  id: string
  owner: string
  version: number
  draw: string
  problem: number
  content: string
  expected: string | null
  handle: string
  name: string
  sharing: number
  notifications: number
  started: number
  ended: number | null
  duration: number
  deadline: number | null
  remaining: number
  reveals: string
  notes: string
  bookmark: number
  result: RunResult | null
  verdict: Verdict | null
  points: number
  notified: number
}
const open = z
  .object({
    token: z.string().uuid(),
    minutes: z.number().int().min(1).max(180).default(30),
    name: z
      .string()
      .trim()
      .regex(/^[가-힣a-zA-Z0-9_-]{1,20}$/)
      .default('연습생'),
    initialTags: z.boolean().default(false),
    handle: handle.default(''),
    sharing: z.boolean().default(false),
    notifications: z.boolean().default(false),
  })
  .strict()
const notes = z.string().max(2000)
const version = z.number().int().positive()
const actions = z.discriminatedUnion('type', [
  z.object({ version, type: z.enum(['pause', 'resume', 'reset']) }),
  z.object({ version, type: z.literal('extend'), minutes: z.number().int().min(1).max(30) }),
  z.object({ version, type: z.literal('reveal'), part: z.enum(['tier', 'tags', 'hint']) }),
  z.object({
    version,
    type: z.literal('finish'),
    result: z.enum(['failed', 'partial', 'solved']),
    answer: z.string().max(1500).optional(),
    notes,
  }),
  z.object({ version, type: z.literal('sync'), notes }),
  z.object({ version, type: z.literal('save'), bookmark: z.boolean(), notes }),
  z.object({ version, type: z.literal('unshare') }),
])
type Action = z.infer<typeof actions>

function raw(owner: string, id: string) {
  const row = db.prepare('SELECT * FROM sessions_v2 WHERE id=? AND owner=?').get(id, owner) as
    Row | undefined
  if (!row) throw new ProblemError('이 브라우저의 풀이를 찾지 못했습니다.', 404)
  return row
}
function left(row: Row, now: number) {
  return row.deadline == null
    ? row.remaining
    : Math.min(row.duration * 1000, Math.max(0, row.deadline - now))
}
function view(row: Row, now = Date.now()): Run {
  const problem = JSON.parse(row.content) as Problem
  const done = row.ended != null
  return {
    id: row.id,
    version: row.version,
    problem,
    handle: row.handle,
    name: row.name,
    sharing: !!row.sharing,
    notifications: !!row.notifications,
    startedAt: row.started,
    endedAt: row.ended,
    durationSec: row.duration,
    deadline: row.deadline,
    remaining: left(row, now),
    reveals: JSON.parse(row.reveals),
    notes: row.notes,
    result: row.result,
    verdict: row.verdict,
    points: row.points,
    bookmark: !!row.bookmark,
    ...(done && row.expected !== null
      ? { answer: row.expected, explanation: book[-row.problem - 1]?.solution }
      : {}),
  }
}

function notify(row: Row, text: string) {
  if (row.notifications && hasDiscord)
    void sendDiscord(
      '실랜디 30 · ' +
        row.name +
        ' · ' +
        (row.problem < 0 ? '연습 ' + -row.problem : '백준 ' + row.problem) +
        ' · ' +
        text,
    )
}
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
  let snapshot: PracticeSnapshot
  db.exec('BEGIN')
  try {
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
    snapshot = {
      active: active ? view(active, serverTime) : null,
      draw,
      review: previous ? view(previous, serverTime) : null,
      book: catalog,
      daily: dailyProgress(owner, serverTime),
      stats,
      serverTime,
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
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
    .enum(['all', 'marked', 'review', 'solved', 'shared', 'daily'])
    .default('all')
    .parse(req.query.scope)
  const search = z.string().trim().max(80).default('').parse(req.query.q)
  const clauses = ['owner=?', 'ended IS NOT NULL']
  const parameters = [own as string]
  if (scope === 'marked') clauses.push('bookmark=1')
  if (scope === 'review') clauses.push("result!='solved'")
  if (scope === 'solved') clauses.push("result='solved'")
  if (scope === 'daily') clauses.push("json_extract(content,'$.studyDay') IS NOT NULL")
  if (scope === 'shared') clauses.push('sharing=1')
  if (search) {
    clauses.push(
      `instr(lower(json_extract(content,'$.titleKo') || ' ' || abs(problem) || ' ' || notes),lower(?))>0`,
    )
    parameters.push(search)
  }
  const where = clauses.join(' AND ')
  const rows = db
    .prepare('SELECT * FROM sessions_v2 WHERE ' + where + ' ORDER BY ended DESC,id DESC LIMIT ? OFFSET ?')
    .all(...parameters, limit, offset) as Row[]
  const filtered = db
    .prepare('SELECT count(*) AS count FROM sessions_v2 WHERE ' + where)
    .get(...parameters)?.count
  const stats = summary(own)
  res.json({ runs: rows.map((row) => view(row)), stats, filtered })
})
router.get('/export', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM sessions_v2 WHERE owner=? ORDER BY started')
    .all(res.locals.owner) as Row[]
  res
    .attachment('silver-practice.json')
    .json({ format: 2, exported: new Date().toISOString(), runs: rows.map((row) => view(row)) })
})
router.post('/', (req, res) => {
  const values = open.parse(req.body)
  const owner: string = res.locals.owner
  const { row, created } = atomic(() => {
    const previous = db
      .prepare('SELECT * FROM sessions_v2 WHERE owner=? AND draw=?')
      .get(owner, values.token) as Row | undefined
    if (previous) return { row: previous, created: false }
    if (db.prepare('SELECT 1 FROM sessions_v2 WHERE owner=? AND ended IS NULL').get(owner))
      throw new ProblemError('다른 풀이가 진행 중입니다. 새로고침하세요.', 409)
    const draw = db
      .prepare('SELECT content,expected FROM candidates WHERE owner=? AND token=?')
      .get(owner, values.token)
    if (!draw) throw new ProblemError('출제한 문제가 바뀌었습니다. 새로고침하세요.', 409)
    const problem = JSON.parse(String(draw.content)) as Problem
    const id = randomUUID(),
      now = Date.now(),
      duration = values.minutes * 60
    if (problem.studyDay && problem.studyDay !== studyDate(now))
      throw new ProblemError('시작 전에 날짜가 바뀌었습니다. 오늘의 공통 문제를 다시 선택하세요.', 409)
    db.prepare(
      `INSERT INTO sessions_v2(id,owner,draw,problem,content,expected,handle,name,sharing,notifications,started,duration,deadline,remaining)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(
      id,
      owner,
      values.token,
      problem.problemId,
      draw.content,
      draw.expected,
      values.handle,
      values.name,
      Number(values.sharing && duration === 1800),
      Number(values.notifications && hasDiscord),
      now,
      duration,
      now + duration * 1000,
      duration * 1000,
    )
    if (values.initialTags && problem.tags.length)
      db.prepare('UPDATE sessions_v2 SET reveals=? WHERE id=?').run(JSON.stringify(['tags']), id)
    db.prepare('DELETE FROM candidates WHERE owner=?').run(owner)
    return { row: raw(owner, id), created: true }
  })
  if (created) notify(row, '풀이 시작 · ' + values.minutes + '분')
  res.status(created ? 201 : 200).json({ run: view(row), serverTime: Date.now() })
})

function modify(owner: string, id: string, action: Action, synced?: 'partial' | 'solved') {
  const row = raw(owner, id)
  if (row.version !== action.version)
    throw new ProblemError('다른 창에서 변경했습니다. 최신 기록을 확인하세요.', 409)
  const now = Date.now()
  row.remaining = left(row, now)
  const reveals = JSON.parse(row.reveals) as Reveal[]
  if (row.ended !== null && action.type !== 'save' && action.type !== 'unshare')
    throw new ProblemError('이미 마친 풀이입니다.', 409)
  switch (action.type) {
    case 'pause':
      if (!row.deadline || !row.remaining)
        throw new ProblemError('진행 중일 때만 잠시 멈출 수 있습니다.', 409)
      row.deadline = null
      row.sharing = 0
      break
    case 'resume':
      if (row.deadline || !row.remaining)
        throw new ProblemError('일시 정지한 풀이만 재개할 수 있습니다.', 409)
      row.deadline = now + row.remaining
      break
    case 'extend': {
      const sec = action.minutes * 60
      if (row.duration + sec > 4 * 3600) throw new ProblemError('최대 4시간까지 연장할 수 있습니다.')
      row.remaining += sec * 1000
      row.duration += sec
      if (row.deadline) row.deadline = now + row.remaining
      row.sharing = 0
      break
    }
    case 'reset':
      row.deadline = null
      row.remaining = row.duration * 1000
      row.sharing = 0
      break
    case 'reveal':
      if (reveals.includes(action.part)) return row
      reveals.push(action.part)
      row.reveals = JSON.stringify(reveals)
      break
    case 'save':
      row.notes = action.notes
      row.bookmark = Number(action.bookmark)
      break
    case 'unshare':
      row.sharing = 0
      row.notifications = 0
      break
    case 'sync':
    case 'finish': {
      if (action.type === 'sync' && !synced) throw new ProblemError('제출 확인에 실패했습니다.', 503)
      const result = action.type === 'finish' ? action.result : synced!
      if (
        row.expected != null &&
        result === 'solved' &&
        (action.type !== 'finish' || normalize(action.answer || '') !== normalize(row.expected))
      )
        throw new ProblemError('검산 결과가 다릅니다. 입력과 출력 형식을 다시 확인하세요.', 422)
      if (!row.remaining) row.sharing = 0
      row.ended = now
      row.deadline = null
      row.notes = action.notes
      row.result = result
      row.verdict = synced
        ? 'solved.ac'
        : result === 'solved' && row.expected != null
          ? 'checked'
          : 'manual'
      row.points = calculateRunPoints({
        result,
        timeRemainingSec: Math.floor(row.remaining / 1000),
        revealsUsed: reveals.filter((r) => r !== 'tier').length,
      })
      break
    }
  }
  db.prepare(
    `UPDATE sessions_v2 SET sharing=?,notifications=?,ended=?,duration=?,deadline=?,remaining=?,reveals=?,notes=?,bookmark=?,
    result=?,verdict=?,points=?,version=version+1 WHERE id=? AND owner=? AND version=?`,
  ).run(
    row.sharing,
    row.notifications,
    row.ended,
    row.duration,
    row.deadline,
    row.remaining,
    row.reveals,
    row.notes,
    row.bookmark,
    row.result,
    row.verdict,
    row.points,
    id,
    owner,
    row.version,
  )
  return raw(owner, id)
}
router.post('/:id/actions', async (req, res) => {
  const owner = res.locals.owner,
    id = req.params.id
  const action = actions.parse(req.body)
  const row = raw(owner, id)
  if (row.version !== action.version) throw new ProblemError('이미 변경된 풀이입니다. 새로고침하세요.', 409)
  let synced: 'partial' | 'solved' | undefined
  if (action.type === 'sync') {
    if (row.ended !== null) throw new ProblemError('이미 마친 풀이입니다.', 409)
    synced = await fetchUserProblemProgress(row.handle, row.problem)
  }
  const updated = atomic(() => modify(owner, id, action, synced))
  if (action.type === 'finish' || action.type === 'sync')
    notify(
      updated,
      '풀이 종료 · ' +
        { solved: '해결', partial: '부분 해결', failed: '미해결' }[updated.result!] +
        ' · ' +
        updated.points +
        '점',
    )
  res.json({ run: view(updated), serverTime: Date.now() })
})
router.post('/:id/notice', (req, res) => {
  const row = raw(res.locals.owner, req.params.id)
  const remain = left(row, Date.now())
  const flag = remain === 0 ? 2 : remain <= 300000 && row.duration > 300 ? 1 : 0
  if (row.ended === null && row.deadline && flag && !(row.notified & flag)) {
    const saved = db
      .prepare(
        'UPDATE sessions_v2 SET notified=notified | ? WHERE id=? AND ended IS NULL AND (notified & ?)=0',
      )
      .run(flag, row.id, flag)
    if (saved.changes) notify(row, flag === 2 ? '시간 종료' : '5분 남음')
  }
  res.json({ ok: true })
})
export default router
