import test from 'node:test'
import assert from 'node:assert/strict'
import { clockCases } from '../../shared/clock-cases.mjs'
import { normalize, readSettings, parseIds } from '../src/utils/preferences'
import { day, left, display, timeChange } from '../src/utils/time'

test('사용 시간 차이는 표시한 두 시간의 초 단위 반올림과 일치한다', () => {
  assert.equal(timeChange(1001, 1900), '같음')
  assert.equal(timeChange(119001, 59000), '01:01 감소')
  assert.equal(timeChange(0, 1), '00:01 증가')
})
test('기본 시각과 초 반올림, 3시간 입력, 시간 초과를 표시한다', () => {
  assert.equal(display(1_800_000), '30:00')
  assert.equal(display(1), '00:01')
  assert.equal(display(60_001), '01:01')
  assert.equal(display(10_800_000), '180:00')
  assert.equal(display(-150), '00:00')
})
test('브라우저 타이머가 공통 일시정지·만료·상한 경계를 지킨다', () => {
  for (const clock of clockCases()) {
    const { now, seconds, deadline, remaining, expected } = clock
    const actual = left({ durationSec: seconds, deadline, remaining }, now)
    assert.equal(actual, expected, JSON.stringify(clock))
  }
})

test('서버의 만료 시각으로 계산하고 중지 중에는 남은 값을 쓴다', () => {
  const run = { deadline: 10_000, durationSec: 5, remaining: 1031 }
  assert.equal(left(run, 10250), 0)
  assert.equal(left(run, 0), 5000)
  assert.equal(left(run, 5200), 4800)
  assert.equal(left({ ...run, deadline: null }, 5200), 1031)
})
test('순위의 날짜 비교는 브라우저 시간대에 의존하지 않는다', () => {
  assert.equal(day('2026-12-28', 6), '2027-01-03')
  assert.equal(day('2024-03-01', -1), '2024-02-29')
})
test('이전 설정에서는 검색 조건만 복구하며 인증 키와 채널을 폐기한다', () => {
  const old = {
    apiKey: 'discard',
    webhookOverride: 'discard',
    queryBoostTags: ['dp', 'dp', '%bad'],
    hideMeta: { tags: false },
    sound: { enabled: false, volume: 0.4 },
  }
  const s = normalize(old, true)
  assert(!JSON.stringify(s).includes('discard'))
  assert.deepEqual(s.includeTags, ['dp'])
  assert(!s.sound && !s.hideTags)
  assert.equal(s.volume, 0.4)
})
test('가져온 파일은 전송, 알림과 공개를 활성화할 수 없다', () => {
  const s = readSettings(
    JSON.stringify({
      defaultDurationMin: 20,
      sharing: true,
      discord: true,
      desktop: true,
      apiKey: 'discard',
    }),
  )
  assert(!s.sharing && !s.discord && !s.desktop)
  assert.equal(s.defaultDurationMin, 20)
  assert.throws(() => readSettings('null'))
  assert.throws(() => readSettings(''.padStart(70000)))
  assert.throws(() => readSettings('bad'))
})
test('출제 기록을 정리하고 설정의 범위를 제한한다', () => {
  const prefs = normalize({
    historyLimit: 2,
    recentProblemIds: [0, 2, 2, -4, 3],
    volume: 2,
    defaultDurationMin: -1,
    name: '한 글',
    bojHandle: '%invalid',
  })
  assert.deepEqual(prefs.recentProblemIds, [2, -4])
  assert.equal(prefs.name, '연습생')
  assert.equal(prefs.bojHandle, '')
  assert.equal(prefs.defaultDurationMin, 30)
  assert(prefs.volume <= 1)
})
test('번호 모음은 공백과 쉼표를 허용하지만 음수, 주소, 중복과 초과 입력을 구분한다', () => {
  assert.deepEqual(parseIds('1001 1001, 2345\n1920'), [1001, 2345, 1920])
  for (const v of ['', '0', '-1', 'https://example.org', '12.5', '1e4', '2 '.repeat(101)])
    assert.throws(() => parseIds(v))
})
