import { test } from 'node:test'
import assert from 'node:assert/strict'
import { enter, draw, book } from './practice-fixture.mjs'

test('공통 문제는 검산 입력만 같고 문제 선택·시계·출력·메모·복습은 계정별이다', async () => {
  const [first, second] = await Promise.all([enter(), enter()])
  const { daily } = await first('runs/workspace')
  const payload = { day: daily.day, previous: null }
  assert.equal(daily.days.length, 7)
  assert.equal(daily.days.at(-1).result, null)
  const [a, b, retry] = await Promise.all([
    first('problems/daily', payload),
    second('problems/daily', payload),
    first('problems/daily', payload),
  ])
  assert.deepEqual(a, retry)
  assert.notEqual(a.token, b.token)
  assert.deepEqual(a.problem, b.problem)
  assert.equal(a.problem.studyDay, daily.day)
  assert.equal(a.problem.titleKo, daily.title)
  assert(!/["'](?:answer|expected|solution|owner|notes)["']/.test(JSON.stringify(a)))
  await first('runs', { token: b.token }, 409)
  const [x, y] = await Promise.all([
    first('runs', { token: a.token }, 201),
    second('runs', { token: b.token, minutes: 10 }, 201),
  ])
  assert.equal(x.run.sharing, false)
  assert.equal(y.run.sharing, false)
  assert.equal(x.run.durationSec, 1800)
  assert.equal(y.run.durationSec, 600)
  await first('problems/daily', payload, 409)
  const answer = book[-a.problem.problemId - 1].solve(a.problem.exercise.input)
  const finish = { type: 'finish', version: 1, result: 'solved', answer, notes: '개인 공부 기록' }
  const done = (await first('runs/' + x.run.id + '/actions', finish)).run
  assert.equal(done.verdict, 'checked')
  assert.equal(done.sharing, false)
  assert.equal((await first('runs/workspace')).daily.days.at(-1).result, 'solved')
  const other = await second('runs/workspace?review=' + x.run.id)
  assert.equal(other.daily.days.at(-1).result, 'active')
  assert.equal(other.active.answer, undefined)
  assert.equal(other.active.notes, '')
  assert.equal(other.review, null)
  assert.equal((await first('runs?scope=daily')).filtered, 1)
  assert.equal((await second('runs?scope=daily')).filtered, 0)
  await first('problems/daily', payload, 409)
  const regular = await draw(first, a.problem.problemId)
  assert.equal(regular.problem.studyDay, undefined)
  assert.equal((await first('runs/workspace')).daily.days.at(-1).result, 'solved')
  await second('runs/' + y.run.id + '/actions', { ...finish, notes: '두 번째 풀이' })
})

test('다른 창의 문제를 덮지 않고, 선택한 문제와 하루치 공통 문제를 서로 전환한다', async () => {
  const api = await enter()
  const {
    daily: { day },
  } = await api('runs/workspace')
  const a = await draw(api, -1)
  await api('problems/daily', { day, previous: null }, 409)
  await api('problems/daily', { day, previous: a.token, answer: '1' }, 400)
  await api('problems/daily', { day: '2020-01-00', previous: a.token }, 409)
  assert.equal((await api('problems/current')).draw.token, a.token)
  const first = await api('problems/daily', { day, previous: a.token })
  const b = await draw(api, -3)
  await api('problems/daily', { day, previous: first.token }, 409)
  assert.equal((await api('problems/current')).draw.token, b.token)
  const next = await api('problems/daily', { day, previous: b.token })
  assert.deepEqual(first.problem, next.problem)
  assert.notEqual(first.token, next.token)
  await api('runs', { token: first.token }, 409)
})

test('서버 자정에는 이전 미시작 문제만 만료하고 진행 중인 풀이는 어제 기록으로 남긴다', async (t) => {
  const { studyDate, rotation } = await import('../dist/daily.js')
  const start = Date.now()
  const [a, b] = await Promise.all([enter(), enter()])
  const midnight = (await a('runs/workspace')).daily.nextDayAt
  let now = midnight - 1000
  t.mock.method(Date, 'now', () => now)
  const day = studyDate(now)
  assert.equal(day, studyDate(start))
  const request = { day, previous: null }
  const [one, two] = await Promise.all([a('problems/daily', request), b('problems/daily', request)])
  const { run } = await a('runs', { token: one.token }, 201)
  now = midnight
  const tomorrow = studyDate(now)
  assert.notEqual(day, tomorrow)
  assert.notEqual(rotation(day), rotation(tomorrow))
  const active = (await a('runs/workspace')).active
  assert.equal(active.id, run.id)
  assert.equal(active.deadline, run.deadline)
  assert.equal(active.remaining, 1799000)
  await b('runs', { token: two.token }, 409)
  await b('problems/daily', { ...request, previous: two.token }, 409)
  const after = await b('problems/daily', { day: tomorrow, previous: two.token })
  assert.equal(after.problem.studyDay, tomorrow)
  await a('runs/' + run.id + '/actions', { type: 'finish', result: 'partial', version: 1, notes: '' })
  const snapshot = await a('runs/workspace')
  assert.deepEqual(snapshot.daily.days.at(-2), { day, result: 'partial' })
  assert.deepEqual(snapshot.daily.days.at(-1), { day: tomorrow, result: null })
  assert.deepEqual((await a('problems/daily', { day: tomorrow, previous: null })).problem, after.problem)
  const indexes = new Set(
    Array.from({ length: book.length }, (_, i) => rotation(studyDate(now + i * 86400000))),
  )
  assert.equal(indexes.size, book.length)
})
