import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'

const secret = randomBytes(24).toString('hex')
const folder = mkdtempSync(path.join(os.tmpdir(), 'sr-unit-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  SILVER_DATA: folder,
  API_KEY: secret,
  TZ: 'Asia/Seoul',
  DISCORD_WEBHOOK_URL: '',
  PUBLIC_ORIGIN: 'http://127.0.0.1:8080',
  PORT: '8080',
})
const { app } = await import('../dist/index.js')
const { db } = await import('../dist/db.js')
const { book } = await import('../dist/workbook.js')
const { monday } = await import('../dist/routes/leaderboard.js')
const { sampleRandomProblem, filters, buildSolvedAcQuery } = await import('../dist/utils/solvedAc.js')
const { validDiscord } = await import('../dist/utils/discord.js')
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const base = 'http://127.0.0.1:' + server.address().port + '/api/'
const nativeFetch = globalThis.fetch
after(async () => {
  server.close()
  await once(server, 'close')
  db.close()
  rmSync(folder, { recursive: true, force: true })
})
function browser() {
  let cookie = ''
  return async (url, payload, expected = 200, extra = {}) => {
    const res = await nativeFetch(base + url, {
      method: payload ? 'POST' : 'GET',
      headers: { cookie, 'Content-Type': 'application/json', ...extra },
      body: payload && JSON.stringify(payload),
    })
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    const result = await res.json()
    assert.equal(res.status, expected, url + ' · ' + (result.error || res.status))
    return result
  }
}
async function enter() {
  const api = browser()
  await api('session', { key: secret })
  return api
}
async function draw(api, id = -1) {
  return api('problems/random', { source: id < 0 ? 'workbook' : 'manual', ids: [id] })
}
async function start(api, id, params = {}) {
  const candidate = await draw(api, id)
  return (await api('runs', { token: candidate.token, ...params }, 201)).run
}

test('서버 키, 레거시 링크, 임의 웹훅, 다른 출처 차단', async () => {
  const api = browser(),
    config = await api('config')
  assert(!JSON.stringify(config).includes(secret))
  assert.equal(config.requiresKey, true)
  assert.equal(config.hasDiscordWebhook, false)
  await api('runs', null, 401)
  await api('session', { key: 'wrong' }, 401)
  await api('session', { key: secret }, 403, { Origin: 'https://other.example.org' })
  await api('session', { key: secret })
  const item = await draw(api)
  await api('runs', { token: item.token, webhookOverride: 'https://example.org' }, 400)
  assert(!validDiscord('https://example.org/'))
  assert(!validDiscord('http://discord.com/api/webhooks/123/a'))
  assert(validDiscord('https://discord.com/api/webhooks/' + '1'.repeat(18) + '/' + 'a'.repeat(48)))
  await api('webhook/discord/test', {}, 409)
})

test('중복 시작과 동시에 제출한 두 결과는 한 번만 반영', async () => {
  const api = await enter()
  const { token } = await draw(api)
  const run = (await api('runs', { token }, 201)).run
  assert.equal((await api('runs', { token })).run.id, run.id)
  await api('problems/random', { source: 'workbook' }, 409)
  const result = await Promise.allSettled(
    ['failed', 'partial'].map((result) =>
      api('runs/' + run.id + '/actions', { type: 'finish', version: 1, result, notes: '' }),
    ),
  )
  assert.equal(result.filter((x) => x.status === 'fulfilled').length, 1)
  assert.equal((await api('runs')).stats.total, 1)
  assert.equal((await api('runs/active')).run, null)
})
test('세션별 기록과 복구 코드 교체', async () => {
  const api = await enter(),
    other = await enter()
  const run = await start(api, 101, { handle: 'private_1' })
  const endpoint = 'runs/' + run.id + '/actions'
  await api(endpoint, { type: 'finish', result: 'solved', notes: '개인 메모', version: 1 })
  await other(endpoint, { type: 'save', bookmark: true, notes: '', version: 2 }, 404)
  assert.equal((await other('runs')).stats.total, 0)
  assert(!JSON.stringify(await other('leaderboard')).includes('private_1'))
  const old = await api('session/recovery', {}),
    fresh = await api('session/recovery', {})
  await other('session', old, 401)
  await other('session', fresh)
  assert.equal((await other('runs')).runs[0].notes, '개인 메모')
  await other('session/logout', {})
  await other('runs', null, 401)
  assert.equal((await api('runs/export')).runs.length, 1)
})

test('연습장은 틀린 답으로 완료할 수 없고 종료 후 검산과 해설을 제공', async () => {
  const api = await enter(),
    run = await start(api, -3)
  assert.equal(run.answer, undefined)
  const check = book[2].solve(run.problem.exercise.input)
  const endpoint = 'runs/' + run.id + '/actions'
  const first = await api(endpoint, { type: 'reveal', part: 'hint', version: 1 })
  assert.deepEqual(first.run.reveals, ['hint'])
  const values = { type: 'finish', version: first.run.version, result: 'solved', notes: '끝나는 시각 우선' }
  await api(endpoint, { ...values, answer: 'x' }, 422)
  const { run: final } = await api(endpoint, { ...values, answer: ' ' + check + '\n' })
  assert.equal(final.answer, check)
  assert.equal(final.verdict, 'checked')
  assert.equal(final.points, 13)
  assert(final.explanation)
  await api(endpoint, { ...values, answer: check, version: final.version }, 409)
})

test('서버 시간, 일시 정지, 시간 추가와 초기화는 한 기록에 적용', async () => {
  const api = await enter(),
    initial = await start(api, 123, { sharing: true })
  const id = initial.id
  const patch = async (type, version, extra = {}) =>
    (await api('runs/' + id + '/actions', { type, version, ...extra })).run
  db.prepare('UPDATE sessions_v2 SET deadline=? WHERE id=?').run(Date.now() + 30000, id)
  const paused = await patch('pause', 1)
  assert(!paused.sharing && paused.deadline === null && paused.remaining <= 30000)
  const extended = await patch('extend', 2, { minutes: 5 })
  assert.equal(extended.remaining, paused.remaining + 300000)
  assert.equal(extended.durationSec, 2100)
  const resumed = await patch('resume', 3)
  assert(resumed.deadline > Date.now())
  const reset = await patch('reset', 4)
  assert.equal(reset.remaining, 2100000)
  await api('runs/' + id + '/actions', { type: 'pause', version: 3 }, 409)
  db.prepare('UPDATE sessions_v2 SET deadline=? WHERE id=?').run(Date.now() - 100, id)
  assert.equal((await api('runs/active')).run.remaining, 0)
  const done = await patch('finish', 5, { result: 'solved', notes: '' })
  assert.equal(done.points, 10)
  assert.equal(done.remaining, 0)
})
test('주간 월요일 경계와 같은 문제 점수 중복 방지', async () => {
  assert.equal(monday('2026-12-13').toISODate(), '2026-12-07')
  assert.equal(monday('2026-12-14').toISODate(), '2026-12-14')
  const api = await enter()
  for (const id of [301, 301, 302]) {
    const run = await start(api, id, { sharing: true, name: '달빛' })
    await api('runs/' + run.id + '/actions', {
      type: 'finish',
      result: 'solved',
      notes: '비공개 노트',
      version: 1,
    })
  }
  const board = await api('leaderboard')
  const own = board.entries.find((x) => x.mine)
  assert.equal(own.count, 2)
  assert.equal(own.points, 30)
  assert(!JSON.stringify(board).includes('비공개 노트'))
  await api('leaderboard?weekStart=2026-02-29', null, 400)
})
test('solved.ac의 실제 페이지 길이로 마지막 후보도 추출하고 필터를 유지', async () => {
  const options = filters.parse({ handle: 'test', includeTags: ['dp'], excludeTags: ['math'] })
  assert.equal(buildSolvedAcQuery(options), '*s -@test -t@test %ko #dp -#math')
  const pages = []
  try {
    globalThis.fetch = async (address) => {
      const page = Number(new URL(address).searchParams.get('page'))
      pages.push(page)
      const nums = page === 1 ? [11, 12] : [13]
      return Response.json({
        count: 3,
        items: nums.map((id) => ({ problemId: id, titleKo: '자료 ' + id, level: 8 })),
      })
    }
    const { problem } = await sampleRandomProblem(options, [], (limit) => limit - 1)
    assert.equal(problem.problemId, 13)
    assert.equal(problem.tier, 'Silver III')
    assert.deepEqual(pages, [1, 2])
  } finally {
    globalThis.fetch = nativeFetch
  }
})
test('외부 검색이 거부되면 재시도 없이 연습장 및 번호 입력을 계속 사용', async () => {
  const api = await enter()
  let calls = 0
  try {
    globalThis.fetch = async () => {
      calls++
      return new Response('upstream denied', { status: 403 })
    }
    const error = await api('problems/random', { source: 'solved.ac' }, 503)
    assert(!error.error.includes('denied'))
    assert.equal(calls, 1)
    assert((await draw(api, -1)).problem.exercise)
    const run = await start(api, 200, { handle: 'sample' })
    await api('runs/' + run.id + '/actions', { version: 1, type: 'sync', notes: '' }, 503)
    assert.equal((await api('runs/active')).run.id, run.id)
  } finally {
    globalThis.fetch = nativeFetch
  }
})
test('풀이별 수동, 제출 조회와 검산을 구분한다', async () => {
  const api = await enter()
  const run = await start(api, 999, { handle: 'sample' })
  try {
    globalThis.fetch = async () =>
      Response.json({ count: 1, items: [{ problemId: 999, titleKo: '예시', level: 9 }] })
    const final = await api('runs/' + run.id + '/actions', { version: 1, type: 'sync', notes: '생각' })
    assert.equal(final.run.verdict, 'solved.ac')
    assert.equal(final.run.result, 'solved')
    const saved = await api('runs/' + run.id + '/actions', {
      type: 'save',
      version: 2,
      notes: '완성',
      bookmark: true,
    })
    assert.equal(saved.run.notes, '완성')
    assert.equal((await api('runs')).stats.marked, 1)
  } finally {
    globalThis.fetch = nativeFetch
  }
})
test('12개 예시와 새 검산 입력이 실행된다', () => {
  assert.equal(book.length, 12)
  for (const e of book) {
    assert.equal(e.solve(e.sample), e.output, e.title)
    for (let i = 0; i < 30; i++) assert.match(e.solve(e.generate()), /^-?\d+( -?\d+)*$/)
  }
})

test('시간을 초과하면 주간 순위에서 빠지고 내 기록에는 남는다', async () => {
  const api = await enter(),
    r = await start(api, 707, { sharing: true })
  db.prepare('UPDATE sessions_v2 SET deadline=? WHERE id=?').run(Date.now() - 1, r.id)
  const saved = await api('runs/' + r.id + '/actions', {
    type: 'finish',
    result: 'solved',
    notes: '',
    version: 1,
  })
  assert(!saved.run.sharing)
  assert.equal(saved.run.remaining, 0)
  assert.equal((await api('runs')).stats.solved, 1)
  assert(!(await api('leaderboard')).mine)
})

test('기록 삭제는 확인 문구가 필요하며 다른 브라우저의 복구 키와 연결을 함께 폐기한다', async () => {
  const api = await enter(),
    other = await enter()
  const entry = await start(api, -5)
  const recovery = await api('session/recovery', {})
  await other('session', recovery)
  await api('session/erase', { confirm: '' }, 400)
  assert.equal((await other('runs/active')).run.id, entry.id)
  await api('session/erase', { confirm: '기록 삭제' })
  await other('runs/active', null, 401)
  await other('session', { ...recovery, key: secret }, 401)
  assert.equal(db.prepare('SELECT * FROM sessions_v2 WHERE id=?').get(entry.id), undefined)
})

test('풀이 검색과 필터는 계정별로 계산하며 페이지가 바뀌어도 전체 통계가 같다', async () => {
  const api = await enter(),
    other = await enter()
  for (const [id, result] of [
    [100, 'solved'],
    [200, 'failed'],
    [300, 'partial'],
  ]) {
    const r = await start(api, id)
    await api('runs/' + r.id + '/actions', {
      type: 'finish',
      result,
      notes: id === 200 ? '모듈러% _' : '',
      version: 1,
    })
    if (id === 300)
      await api('runs/' + r.id + '/actions', { type: 'save', notes: '모듈러', bookmark: true, version: 2 })
  }
  assert.equal((await api('runs?q=' + encodeURIComponent('모듈러') + '&limit=1&offset=1')).filtered, 2)
  assert.equal((await api('runs?q=%25')).filtered, 1)
  assert.equal((await api('runs?scope=review')).filtered, 2)
  assert.equal((await api('runs?scope=marked')).runs[0].problem.problemId, 300)
  assert.equal((await api('runs?scope=solved')).stats.total, 3)
  assert.equal((await other('runs?q=200')).filtered, 0)
  await api('runs?scope=everything', null, 400)
})

test('유형을 처음부터 표시해도 한 번만 차감하며 순위 공개를 취소할 수 있다', async () => {
  const api = await enter(),
    run = await start(api, -2, { initialTags: true, sharing: true })
  const edit = 'runs/' + run.id + '/actions'
  assert.deepEqual(run.reveals, ['tags'])
  await api(edit, { type: 'reveal', part: 'hint', version: 1 })
  const { run: done } = await api(edit, {
    type: 'finish',
    answer: book[1].solve(run.problem.exercise.input),
    result: 'solved',
    notes: '',
    version: 2,
  })
  assert.equal(done.points, 13)
  assert((await api('leaderboard')).mine)
  await api(edit, { type: 'unshare', version: done.version })
  assert(!(await api('leaderboard')).mine)
})

test('연습장 복구는 한 계정의 30분 시계, 문제, 종료 결과만 일관되게 돌려준다', async () => {
  const api = await enter()
  const other = await enter()
  const empty = await api('runs/workspace')
  assert.equal(empty.active, null)
  assert.equal(empty.review, null)
  assert.equal(empty.draw, null)
  assert.equal(empty.stats.total, 0)
  assert.equal(empty.book.length, book.length)
  const candidate = await draw(api)
  const pending = await api('runs/workspace')
  assert.deepEqual(pending.draw, candidate)
  const token = candidate.token
  const { run } = await api('runs', { token, sharing: true }, 201)
  const url = 'runs/workspace?review=' + run.id
  const current = await api(url)
  assert.equal(current.active.durationSec, 1800)
  assert.equal(current.active.deadline, run.startedAt + 1800000)
  assert.equal(current.active.remaining, run.deadline - current.serverTime)
  assert.equal(current.active.answer, undefined)
  assert.equal(current.review, null)
  assert.equal(current.draw, null)
  assert.equal((await api('runs', { token })).run.id, run.id)
  const path = 'runs/' + run.id + '/actions'
  const paused = (await api(path, { type: 'pause', version: 1 })).run
  const restore = await api('session/recovery', {})
  const guest = browser()
  await guest('session', { key: secret, restore: restore.restore })
  const recovered = await guest(url)
  assert.equal(recovered.active.id, run.id)
  assert.equal(recovered.active.deadline, null)
  assert.equal(recovered.active.remaining, paused.remaining)
  assert.equal(recovered.active.sharing, false)
  await guest(path, { type: 'resume', version: 2 })
  const finished = (await guest(path, { type: 'finish', version: 3, result: 'partial', notes: '복습' })).run
  const after = await api(url)
  assert.equal(after.active, null)
  assert.equal(after.stats.total, 1)
  assert.deepEqual(after.review, finished)
  assert.equal((await api('runs/workspace')).review, null)
  assert.equal((await other(url)).review, null)
  assert.equal((await other(url)).stats.total, 0)
  await api('runs/workspace?review=bad', null, 400)
  await draw(api, -2)
  assert.equal((await api(url)).review, null)
})

test('기본 도전은 마감 1ms 전까지 순위 대상이고 마감 시각에는 자동 제출하지 않는다', async (t) => {
  const startTime = Date.now()
  let now = startTime
  t.mock.method(Date, 'now', () => now)
  const early = await enter()
  const late = await enter()
  const first = await start(early, 1012, { sharing: true })
  const second = await start(late, 1012, { sharing: true })
  assert.equal(first.deadline, startTime + 30 * 60 * 1000)
  assert.equal(second.deadline, first.deadline)
  now = first.deadline - 1
  const finish = { type: 'finish', version: 1, result: 'solved', notes: '' }
  assert.equal((await early('runs/workspace')).active.remaining, 1)
  const a = (await early('runs/' + first.id + '/actions', finish)).run
  assert.equal(a.sharing, true)
  assert.equal(a.remaining, 1)
  now = first.deadline
  const snapshot = await late('runs/workspace?review=' + second.id)
  assert.equal(snapshot.active.remaining, 0)
  assert.equal(snapshot.active.result, null)
  assert.equal(snapshot.stats.total, 0)
  assert.equal(snapshot.review, null)
  const b = (await late('runs/' + second.id + '/actions', finish)).run
  assert.equal(b.sharing, false)
  assert.equal(b.remaining, 0)
  assert.equal((await late('runs/workspace')).stats.total, 1)
})
