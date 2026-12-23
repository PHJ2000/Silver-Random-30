import test from 'node:test'
import assert from 'node:assert/strict'
import { clockCases } from '../../shared/clock-cases.mjs'
import { actions, left, transition, view } from '../dist/runs/state.js'
import { book, fromBook } from '../dist/workbook.js'

const start = Date.UTC(2026, 2, 1)
const exercise = fromBook(-1)
const row = Object.freeze({
  id: 'one',
  owner: 'from-server',
  draw: 'private',
  version: 4,
  content: JSON.stringify(exercise.problem),
  problem: -1,
  expected: exercise.expected,
  handle: '',
  name: '연습',
  sharing: 1,
  notifications: 1,
  started: start,
  ended: null,
  remaining: 1800000,
  duration: 1800,
  deadline: start + 1800000,
  reveals: '[]',
  notes: '',
  result: null,
  verdict: null,
  points: 0,
  bookmark: 0,
  notified: 0,
})
function change(current, action, now = start, verified) {
  return transition(current, actions.parse({ version: current.version, ...action }), now, verified)
}

test('서버 판정이 공통 일시정지·만료·상한 경계를 지킨다', () => {
  for (const clock of clockCases()) {
    const { now, seconds, deadline, remaining, expected } = clock
    const actual = left({ ...row, duration: seconds, deadline, remaining }, now)
    assert.equal(actual, expected, JSON.stringify(clock))
  }
})

test('문제 파일로 나누어도 기존 음수 ID와 해설, 예제 출력이 바뀌지 않는다', () => {
  const titles = [
    '야간 도서관의 조도',
    '옥상 상영회',
    '라디오 부스',
    '포인트 정산',
    '뒷줄에서 본 무대',
    '한 줄 전시장',
    '방송 파일 나누기',
    '이어지는 등불',
    '사진 인화 주문',
    '느린 구간 찾기',
    '나무 표찰 배열',
    '다음 셔틀까지',
  ]
  titles.forEach((title, i) => {
    const id = -i - 1
    const { problem, expected } = fromBook(id)
    assert.equal(problem.titleKo, title)
    assert.equal(problem.problemId, id)
    assert.equal(book[i].solve(problem.exercise.sampleInput), problem.exercise.sampleOutput)
    const reviewed = view({
      ...row,
      problem: id,
      content: JSON.stringify(problem),
      expected,
      ended: start,
      deadline: null,
    })
    assert.equal(reviewed.explanation, book[i].solution)
    assert.equal(reviewed.answer, expected)
  })
})

test('서버 기준 시각으로 일시 정지, 연장, 재개하고 4시간 초과를 거절한다', () => {
  assert.equal(left(row, start - 123), 1800000)
  assert.equal(left(row, row.deadline), 0)
  const paused = change(row, { type: 'pause' }, start + 1001)
  assert.equal(paused.sharing, 0)
  assert.equal(paused.deadline, null)
  assert.equal(left(paused, start + 7200000), 1798999)
  const extended = change(paused, { type: 'extend', minutes: 1 }, start + 5000)
  assert.equal(extended.deadline, null)
  assert.equal(extended.remaining, 1858999)
  const active = change(extended, { type: 'resume' }, start + 7000)
  assert.equal(active.deadline, start + 7000 + 1858999)
  assert.throws(() => change(row, { type: 'pause' }, row.deadline), { status: 409 })
  assert.throws(() => change({ ...row, duration: 14400 }, { type: 'extend', minutes: 1 }), { status: 400 })
})

test('반복 힌트, 이전 버전, 오답은 기존 기록을 변경하지 않는다', () => {
  const first = Object.freeze(change(row, { type: 'reveal', part: 'hint' }))
  assert.equal(change(first, { type: 'reveal', part: 'hint' }), null)
  assert.throws(() => change(first, { type: 'pause', version: 3 }), { status: 409 })
  assert.throws(() => change(first, { type: 'finish', notes: '', result: 'solved', answer: '틀림' }), {
    status: 422,
  })
  assert.equal(first.ended, null)
  assert.equal(row.reveals, '[]')
  const publicRun = view(first, start)
  for (const key of ['expected', 'answer', 'explanation', 'owner', 'draw']) assert.ok(!(key in publicRun))
})

test('정답은 완료 뒤에만 노출하고 등급 확인과 힌트의 감점을 구분한다', () => {
  const finish = {
    type: 'finish',
    notes: '풀이',
    result: 'solved',
    answer: ' \n' + exercise.expected + '\t',
  }
  const tier = change(row, { type: 'reveal', part: 'tier' })
  assert.equal(change(tier, finish).points, 15)
  const hint = change(tier, { type: 'reveal', part: 'hint' })
  const done = change(hint, finish)
  assert.equal(done.points, 13)
  assert.equal(done.verdict, 'checked')
  assert.equal(view(done).answer, exercise.expected)
  assert.equal(change(row, finish, row.deadline).sharing, 0)
  assert.throws(() => change(done, finish), { status: 409 })
  const marked = change(done, { type: 'save', notes: '복습', bookmark: true })
  assert.equal(marked.points, done.points)
  assert.equal(marked.bookmark, 1)
  assert.equal(change(marked, { type: 'unshare' }).notifications, 0)
})

test('외부 확인은 검증된 결과가 있을 때만 기록하고 내부 문제의 검산을 우회하지 않는다', () => {
  const sync = { type: 'sync', notes: '' }
  assert.throws(() => change(row, sync), { status: 503 })
  assert.throws(() => change(row, sync, start, 'solved'), { status: 422 })
  const verified = change({ ...row, expected: null, problem: 1000 }, sync, start, 'partial')
  assert.equal(verified.verdict, 'solved.ac')
  assert.equal(verified.result, 'partial')
  assert.equal(verified.points, 0)
})
