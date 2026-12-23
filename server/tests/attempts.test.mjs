import assert from 'node:assert/strict'
import { test } from 'node:test'
import { enter, start, book, db } from './practice-fixture.mjs'

const path = (run) => 'runs/' + run.id + '/attempts'
async function practice(api, id, result = 'solved', hint = false) {
  let run = await start(api, id)
  const act = (action) => api('runs/' + run.id + '/actions', { version: run.version, ...action })
  if (hint) run = (await act({ type: 'reveal', part: 'hint' })).run
  const answer = id < 0 ? book[-id - 1].solve(run.problem.exercise.input) : undefined
  return (await act({ type: 'finish', result, answer, notes: '개인 메모' })).run
}
test('비교는 같은 사람의 끝낸 같은 문제만 포함하고 메모, 식별자, 답, 입력을 보내지 않는다', async () => {
  const me = await enter(),
    other = await enter()
  await practice(other, -1)
  await practice(me, 1)
  const first = await practice(me, -1, 'partial')
  await practice(me, -1, 'solved', true)
  await practice(me, -2)
  const last = await practice(me, -1)
  const active = await start(me, -1)
  await other(path(first), undefined, 404)
  await me(path(active), undefined, 409)
  const before = await me('runs?scope=due')
  const data = await me(path(last))
  assert.equal(data.total, 3)
  assert.equal(data.solved, 2)
  assert.equal(data.withoutHint, 1)
  assert.deepEqual(
    data.items.map((row) => [row.number, row.result, row.verdict, row.hint]),
    [
      [3, 'solved', 'checked', false],
      [2, 'solved', 'checked', true],
      [1, 'partial', 'manual', false],
    ],
  )
  assert.deepEqual(Object.keys(data.items[0]).sort(), [
    'bookmark',
    'endedAt',
    'hint',
    'number',
    'result',
    'usedMs',
    'verdict',
  ])
  assert.equal(data.items[0].usedMs, last.durationSec * 1000 - last.remaining)
  assert.equal((await me(path(first))).total, 1)
  assert.deepEqual(await me('runs?scope=due'), before)
})
test('새 풀이를 마쳐도 이전 기록의 횟수와 페이지가 밀리지 않는다', async () => {
  const api = await enter()
  const runs = []
  for (let n = 0; n < 8; n++) runs.push(await practice(api, 1111, n === 0 ? 'failed' : 'solved'))
  const url = path(runs[7])
  const first = await api(url)
  assert.equal(first.total, 8)
  assert.equal(first.solved, 7)
  assert.equal(first.pages, 2)
  assert.equal(first.items.length, 6)
  assert.equal(first.items[0].verdict, 'manual')
  await practice(api, 1111)
  assert.deepEqual(await api(url), first)
  const older = await api(url + '?page=2')
  assert.deepEqual(
    older.items.map((r) => r.number),
    [2, 1],
  )
  assert.equal(older.items[1].result, 'failed')
  for (const page of ['', '0', '3.3', '1&page=1', '+4', '-1', '10000000'])
    await api(url + '?page=' + page, undefined, 400)
  await api(url + '?page=3', undefined, 404)
})
test('같은 시각에 끝난 기록도 복습 노트 순서대로 표시하고 체크한 복습 표시를 반영한다', async () => {
  const api = await enter()
  const runs = [await practice(api, 2000)]
  runs.push(await practice(api, 2000))
  runs.sort((a, b) => (a.id < b.id ? -1 : 1))
  for (const run of runs)
    db.prepare('UPDATE sessions_v2 SET ended=?,remaining=? WHERE id=?').run(1800000000000, 0, run.id)
  await api('runs/' + runs[0].id + '/actions', {
    type: 'save',
    version: runs[0].version,
    notes: '내용',
    bookmark: true,
  })
  const first = await api(path(runs[0]))
  assert.equal(first.total, 1)
  assert.equal(first.items[0].usedMs, 1800000)
  const last = await api(path(runs[1]))
  assert.deepEqual(
    last.items.map((row) => row.bookmark),
    [false, true],
  )
})
