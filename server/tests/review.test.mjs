import assert from 'node:assert/strict'
import { test } from 'node:test'
import { enter, start, book } from './practice-fixture.mjs'
const { planReviews } = await import('../dist/runs/review.js')

const moment = (day) => Date.parse(day + '+09:00')
const step = (id, when, result = 'solved', fields = {}) => ({
  id,
  problem: 123,
  result,
  ended: moment(when),
  bookmark: 0,
  reveals: '[]',
  ...fields,
})
const at = (attempts, when) => planReviews(attempts, moment(when))

test('복습은 서버 자정과 1·3·7일 간격을 따르며 같은 날이나 예정일 전 중복 성공은 단계를 건너뛰지 않는다', () => {
  const runs = [step('a', '2024-02-28T23:58', 'failed'), step('b', '2024-02-28T23:59')]
  const pending = at(runs, '2024-02-28T23:59')
  assert.deepEqual(pending.items, [
    { id: 'b', passes: 1, due: '2024-02-29', stage: 'later', cause: 'failed' },
  ])
  assert.equal(at(runs, '2024-02-29T00:00').counts.due, 1)
  runs.push(step('c', '2024-02-29T00:01'), step('d', '2024-02-29T11:00'), step('e', '2024-03-02T00:00'))
  assert.deepEqual(at(runs, '2024-03-02T02:00').items[0], {
    id: 'e',
    passes: 2,
    due: '2024-03-03',
    stage: 'later',
    cause: 'failed',
  })
  runs.push(step('f', '2024-03-04T14:00'))
  assert.equal(at(runs, '2024-03-10T12:00').items[0].due, '2024-03-11')
  runs.push(step('g', '2024-03-11T00:00'), step('h', '2024-03-12T23:00'))
  const complete = at(runs, '2024-03-13T00:00')
  assert.deepEqual(complete.counts, { mastered: 1, due: 0, later: 0 })
  assert.equal(complete.items[0].passes, 4)
  assert.equal(complete.items[0].due, null)
  runs.push(step('i', '2024-03-13T00:01', 'partial'))
  assert.deepEqual(at(runs, '2024-03-13T00:02').items, [
    { id: 'i', passes: 0, due: '2024-03-13', stage: 'due', cause: 'partial' },
  ])
})

test('유형만 공개한 문제와 진행 중인 문제는 제외하고 힌트·표시·미해결은 문제 번호별로 모은다', () => {
  const rows = [
    step('a', '2025-12-30T10:00', 'solved', { problem: 14, reveals: '["tags","tier"]' }),
    step('b', '2025-12-30T10:01', 'solved', { problem: 1, reveals: '["hint"]' }),
    step('c', '2025-12-31T10:02', 'solved', { problem: -1, bookmark: 1 }),
    step('d', '2025-12-31T10:03', 'partial', { problem: -1 }),
    step('e', '2025-12-31T10:04', 'solved', { problem: 3, bookmark: 1 }),
    step('f', '2025-12-31T10:05', null, { problem: 15, bookmark: 1 }),
  ]
  const plan = at(rows, '2026-01-01T12:34')
  assert.deepEqual(
    plan.items.map((i) => [i.id, i.cause]),
    [
      ['b', 'hint'],
      ['d', 'partial'],
      ['e', 'marked'],
    ],
  )
  assert.equal(plan.counts.due, 3)
  rows[4].bookmark = 0
  assert.equal(at(rows, '2026-01-01T12:34').items.length, 2)
})

const submit = (api, run, result, notes, answer) =>
  api('runs/' + run.id + '/actions', { type: 'finish', version: run.version, result, notes, answer })
test('복습 일정은 본인 완료 기록만 쓰며 최근 메모 검색과 페이지가 같은 문제를 중복 집계하지 않는다', async () => {
  const api = await enter(),
    other = await enter()
  await submit(other, await start(other, -1), 'failed', '다른 계정의 메모')
  await submit(api, await start(api, -1), 'partial', '처음 메모')
  await submit(api, await start(api, 1), 'failed', '번호 직접 입력')
  const latest = await start(api, -1)
  await submit(api, latest, 'failed', '최근 메모')
  const inProgress = await start(api, -2)
  const page = await api('runs?scope=due&limit=1')
  const next = await api('runs?scope=due&limit=1&offset=1')
  assert.equal(page.filtered, 2)
  assert.equal(page.plan.counts.due, 2)
  assert.equal(page.stats.total, 3)
  assert.equal(page.plan.items[0].id, page.runs[0].id)
  assert.notEqual(page.runs[0].id, next.runs[0].id)
  for (const data of [page, next]) {
    assert.ok(!JSON.stringify(data).includes('다른 계정의 메모'))
    assert.ok(!JSON.stringify(data).includes(inProgress.id))
  }
  const found = await api('runs?scope=due&q=' + encodeURIComponent('최근 메모'))
  assert.equal(found.filtered, 1)
  assert.equal(found.plan.items[0].id, latest.id)
  assert.equal(found.plan.counts.due, 2)
  assert.equal((await api('runs?scope=due&q=' + encodeURIComponent('처음 메모'))).filtered, 0)
  assert.equal((await api('runs?scope=review')).filtered, 3)
  await submit(api, inProgress, 'solved', '확인', book[1].solve(inProgress.problem.exercise.input))
  const retry = await start(api, -1)
  await submit(api, retry, 'solved', '성공', book[0].solve(retry.problem.exercise.input))
  const later = await api('runs?scope=later')
  assert.equal(later.filtered, 1)
  assert.equal(later.runs[0].id, retry.id)
  assert.equal(later.plan.items[0].passes, 1)
  assert.equal((await other('runs?scope=later')).filtered, 0)
  assert.equal((await api('runs?scope=due')).filtered, 1)
  assert.equal((await api('runs?scope=mastered')).filtered, 0)
})
