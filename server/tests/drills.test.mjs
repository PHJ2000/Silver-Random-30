import assert from 'node:assert/strict'
import { test } from 'node:test'
import { enter, start, book, db } from './practice-fixture.mjs'
import { checkDrill } from '../dist/workbook.js'

const path = (run) => 'runs/' + run.id + '/drills'
const finish = (api, run) =>
  api('runs/' + run.id + '/actions', {
    type: 'finish',
    result: 'failed',
    version: run.version,
    notes: '개인 기록',
  })

test('경계값 연습은 마친 내 풀이에서만 열 수 있다', async () => {
  const own = await enter(),
    other = await enter()
  const run = await start(own, -1)
  await own(path(run), undefined, 409)
  await own(path(run), { index: 0, reveal: true }, 409)
  await finish(own, run)
  await other(path(run), undefined, 404)
  await other(path(run), { index: 0, reveal: true }, 404)
  const external = await start(own, 1000)
  await finish(own, external)
  await own(path(external), undefined, 404)
})

test('풀이 점수, 메모, 공개 여부, 현재 타이머와 다음 일정을 바꾸지 않는다', async () => {
  const own = await enter()
  const run = await start(own, -1)
  await finish(own, run)
  await start(own, -2)
  const state = () =>
    db
      .prepare(
        'SELECT * FROM sessions_v2 WHERE id=? OR owner=(SELECT owner FROM sessions_v2 WHERE id=?) ORDER BY id',
      )
      .all(run.id, run.id)
  const original = state()
  const url = path(run)
  const drills = await own(url)
  assert.deepEqual(
    drills,
    book[0].drills.map(({ title, input }) => ({ title, input })),
  )
  assert.deepEqual(await own(url, { index: 0, answer: '8 2' }), {
    status: 'different',
    position: 2,
    kind: 'value',
  })
  assert.deepEqual(await own(url, { index: 0, answer: '8' }), {
    status: 'different',
    position: 2,
    kind: 'missing',
  })
  assert.deepEqual(await own(url, { index: 0, answer: '8 1 부가' }), {
    status: 'different',
    position: 3,
    kind: 'extra',
  })
  const right = await own(url, { index: 0, answer: ' 8\n 1\t' })
  assert.equal(right.status, 'correct')
  assert.deepEqual(await own(url, { index: 0, reveal: true }), { ...right, status: 'shown' })
  for (const data of [
    {},
    { index: 0, answer: '  ' },
    { index: 0, reveal: false },
    { index: 0, answer: 'x', reveal: true },
    { index: 0, answer: 'x'.repeat(1501) },
    { index: 0.5, answer: '1' },
  ])
    await own(url, data, 400)
  await own(url, { index: 3, reveal: true }, 404)
  assert.deepEqual(state(), original)
})

test('모든 경계값 문제에 정답을 제출하거나 해설을 요청할 수 있다', () => {
  for (const e of book)
    e.drills.forEach((d, i) => {
      const expected = e.solve(d.input)
      assert.ok(d.title && d.why)
      assert.deepEqual(checkDrill(e, i, expected), { status: 'correct', expected, why: d.why })
      assert.deepEqual(checkDrill(e, i, null), { status: 'shown', expected, why: d.why })
    })
})
