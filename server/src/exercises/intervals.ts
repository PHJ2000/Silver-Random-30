import { type Exercise, ints, ranges } from './exercise.js'

export const rooftop: Exercise = {
  title: '옥상 상영회',
  skill: '그리디',
  tier: '기본',
  statement:
    '스크린 하나에 신청된 영상 N개의 시작과 종료 시각이 정해져 있다. 서로 겹치지 않게 상영할 수 있는 최대 영상 수를 구하라. 이전 영상이 끝나는 즉시 다음 영상을 시작할 수 있다.',
  constraints:
    '첫 줄은 N, 다음 N줄은 정수 시작 시각과 종료 시각이다. 1 ≤ N ≤ 100,000, 0 ≤ 시작 < 종료 ≤ 10억.',
  sample: '5\n1 4\n2 3\n3 6\n5 7\n6 8',
  output: '3',
  hint: '첫 영상을 고른 뒤 남길 수 있는 시간을 생각하자.',
  solution:
    '종료 시각 오름차순으로 정렬하고, 마지막에 선택한 영상이 끝난 뒤 시작하는 영상만 센다. 최적 선택의 첫 영상을 가장 일찍 끝나는 것으로 바꿔도 이후에 넣을 수 있던 영상을 잃지 않는다. O(N log N).',
  generate: () => '11\n' + ranges(11),
  solve: (input) => {
    const rows = input
      .split('\n')
      .slice(1)
      .map(ints)
      .sort((a, b) => a[1] - b[1])
    let last = 0,
      total = 0
    for (const [s, e] of rows)
      if (s >= last) {
        last = e
        total++
      }
    return String(total)
  },
}

export const radio: Exercise = {
  title: '라디오 부스',
  skill: '정렬과 스위핑',
  tier: '응용',
  statement:
    '각 팀의 녹음 예약은 정해진 시각에 시작하고 끝난다. 모든 예약을 받으려면 부스가 최소 몇 개 필요한가? 종료 시각과 시작 시각이 같으면 같은 부스를 쓸 수 있다.',
  constraints:
    '첫 줄은 N, 다음 N줄은 정수 시작 시각과 종료 시각이다. 1 ≤ N ≤ 200,000, 0 ≤ 시작 < 종료 ≤ 10억.',
  sample: '4\n1 4\n2 6\n4 7\n5 6',
  output: '3',
  hint: '같은 시각에 생긴 빈자리를 먼저 반영해야 한다.',
  solution:
    '모든 시작을 +1, 종료를 −1 사건으로 만든다. 시각이 같으면 종료 사건부터 처리한다. 시간순으로 누적한 동시 녹음 수의 최댓값이 답이다. O(N log N).',
  generate: () => '13\n' + ranges(13),
  solve: (input) => {
    const events = input
      .split('\n')
      .slice(1)
      .map(ints)
      .flatMap(([s, e]) => [
        [s, 1],
        [e, -1],
      ])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    let now = 0,
      peak = 0
    for (const [, diff] of events) {
      now += diff
      peak = Math.max(peak, now)
    }
    return String(peak)
  },
}
