import { studyDate } from '../daily.js'
import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { book, checkDrill } from '../workbook.js'
import history from './history.js'
import { actions, left, transition, view, type Action, type Row } from '../runs/state.js'
import type { Problem } from '../../../shared/types.js'
import { db, atomic, readSnapshot } from '../db.js'
import { attemptHistory } from '../runs/attempts.js'
import { ProblemError } from '../errors.js'
import { sendDiscord, hasDiscord } from '../utils/discord.js'
import { handle } from '../utils/solvedAc.js'
import { fetchUserProblemProgress } from '../utils/progress.js'

const router = Router()

router.use(history)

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

function raw(owner: string, id: string) {
  const row = db.prepare('SELECT * FROM sessions_v2 WHERE id=? AND owner=?').get(id, owner) as
    Row | undefined
  if (!row) throw new ProblemError('이 브라우저의 풀이를 찾지 못했습니다.', 404)
  return row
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
  const current = raw(owner, id)
  const row = transition(current, action, Date.now(), synced)
  if (!row) return current
  const updated = db
    .prepare(
      `UPDATE sessions_v2 SET sharing=?,notifications=?,ended=?,duration=?,deadline=?,remaining=?,reveals=?,notes=?,bookmark=?,
    result=?,verdict=?,points=?,version=version+1 WHERE id=? AND owner=? AND version=?`,
    )
    .run(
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
  if (updated.changes !== 1)
    throw new ProblemError('다른 창에서 변경했습니다. 최신 기록을 확인하세요.', 409)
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
router.get('/:id/attempts', (req, res) => {
  const page = z.string().regex(/^[1-9]\d{0,6}$/).default('1').transform(Number).parse(req.query.page)
  res.json(readSnapshot(() => attemptHistory(raw(res.locals.owner, req.params.id), page)))
})

// Finished, privately owned workbook sessions only. Drills never use the
// scored transition, reveal the active answer or change a review deadline.
function completedExercise(owner: string, id: string) {
  const row = raw(owner, id)
  if (row.ended === null) throw new ProblemError('풀이를 마친 뒤 연습할 수 있습니다.', 409)
  const exercise = book[-row.problem - 1]
  if (!exercise) throw new ProblemError('내장 연습장 문제만 지원합니다.', 404)
  return exercise
}

const drillIndex = z.number().int().nonnegative()
const drillAction = z.union([
  z.object({ index: drillIndex, answer: z.string().max(1500).trim().min(1) }).strict(),
  z.object({ index: drillIndex, reveal: z.literal(true) }).strict(),
])

router.get('/:id/drills', (req, res) => {
  const { drills } = completedExercise(res.locals.owner, req.params.id)
  res.json(drills.map(({ title, input }) => ({ title, input })))
})
router.post('/:id/drills', (req, res) => {
  const exercise = completedExercise(res.locals.owner, req.params.id)
  const data = drillAction.parse(req.body)
  res.json(checkDrill(exercise, data.index, 'answer' in data ? data.answer : null))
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
