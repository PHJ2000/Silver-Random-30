import { randomInt } from 'node:crypto'
import type { Problem } from '../../shared/types.js'
import { ProblemError } from './errors.js'

// Each exercise has its own visible example and a fresh verification case.
// Only the server retains the latter's answer until the run is finished.
export interface Exercise {
  title: string
  skill: string
  tier: '기본' | '응용' | '도전'
  statement: string
  constraints: string
  sample: string
  output: string
  hint: string
  solution: string
  generate: () => string
  solve: (input: string) => string
}
const int = (n: number) => randomInt(1, n + 1)
const list = (n: number, fn: () => number) => Array.from({ length: n }, fn)
const ints = (input: string) => input.split(/\s+/).map(Number)
const ranges = (n: number) =>
  Array.from({ length: n }, () => {
    const start = int(20)
    return start + ' ' + (start + int(8))
  }).join('\n')
export const book: Exercise[] = [
  {
    title: '야간 도서관의 조도',
    skill: '슬라이딩 윈도우',
    tier: '기본',
    statement:
      '일렬로 늘어선 N개 책상에서 연속한 K개를 골라 스터디석으로 쓰려 한다. 조도의 합이 가장 큰 구간을 찾고, 그 합과 첫 책상 번호를 공백으로 구분해 출력하라. 동률이면 더 앞선 구간을 고른다. 책상 번호는 1부터 시작한다.',
    constraints:
      '첫 줄은 N K, 다음 줄은 조도 N개다. 1 ≤ K ≤ N ≤ 200,000, 조도는 0 이상 10,000 이하의 정수다.',
    sample: '6 3\n3 2 5 1 4 2',
    output: '10 1',
    hint: '창을 오른쪽으로 한 칸 옮기면 두 책상만 바뀐다.',
    solution:
      '첫 K개 합으로 시작한다. 다음 값을 더하고 창 왼쪽 값을 뺀다. 합이 기존 최댓값보다 클 때만 시작점을 바꾸면 동률에서 앞선 번호가 유지된다. O(N).',
    generate: () => '13 4\n' + list(13, () => int(14)).join(' '),
    solve: (input) => {
      const [n, k, ...a] = ints(input)
      let sum = a.slice(0, k).reduce((s, v) => s + v, 0),
        max = sum,
        first = 1
      for (let i = k; i < n; i++) {
        sum += a[i] - a[i - k]
        if (sum > max) {
          max = sum
          first = i - k + 2
        }
      }
      return max + ' ' + first
    },
  },
  {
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
  },
  {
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
  },
  {
    title: '포인트 정산',
    skill: '누적 합과 해시',
    tier: '응용',
    statement:
      'N일 동안 포인트가 매일 증가하거나 감소했다. 연속한 하루 이상의 기간 중 포인트 변화량 합이 정확히 K인 기간의 개수를 출력하라.',
    constraints:
      '첫 줄은 N K, 둘째 줄은 정수 변화량 N개다. 1 ≤ N ≤ 200,000. K와 각 변화량의 절댓값은 10,000 이하다.',
    sample: '5 2\n1 1 0 2 -2',
    output: '5',
    hint: '현재 누적 합이 S라면 앞서 본 어떤 값과 짝지어야 할까?',
    solution:
      '빈 구간까지의 누적 합 0을 한 번 기록한다. 매일 누적 합 S를 갱신하고 S−K의 기존 등장 횟수를 답에 더한 뒤 S를 기록한다. 횟수는 64비트 정수가 필요할 수 있다. 평균 O(N).',
    generate: () => '16 ' + (int(5) - 3) + '\n' + list(16, () => int(7) - 4).join(' '),
    solve: (input) => {
      const [, k, ...a] = ints(input),
        counts = new Map([[0, 1]])
      let total = 0,
        s = 0
      for (const x of a) {
        s += x
        total += counts.get(s - k) ?? 0
        counts.set(s, 1 + (counts.get(s) ?? 0))
      }
      return String(total)
    },
  },
  {
    title: '뒷줄에서 본 무대',
    skill: '스택',
    tier: '응용',
    statement:
      '앞에서부터 관객의 키 N개가 주어진다. 각 관객에 대해 자신보다 키가 큰 앞사람 중 가장 가까운 사람의 번호를 출력하라. 없으면 0을 출력한다. 번호는 앞에서부터 1로 시작한다.',
    constraints:
      '첫 줄은 N, 둘째 줄은 키 N개다. 1 ≤ N ≤ 500,000. 키는 1 이상 300 이하의 정수다. 답 N개를 한 줄에 출력한다.',
    sample: '6\n170 165 165 180 155 169',
    output: '0 1 1 0 4 4',
    hint: '나는 키가 같거나 더 작은 앞사람보다 뒤에 오는 모두에게 더 좋은 후보가 된다.',
    solution:
      '앞에서부터 인덱스를 스택에 쌓는다. 새 키 이하인 후보를 모두 버리면 스택 맨 위가 가장 가까운 더 큰 사람이다. 인덱스마다 최대 한 번 들어가고 한 번 나온다. O(N).',
    generate: () => '12\n' + list(12, () => 150 + int(8) * 5).join(' '),
    solve: (input) => {
      const a = ints(input).slice(1),
        stack: number[] = []
      return a
        .map((v, i) => {
          while (stack.length && a[stack.at(-1)!] <= v) stack.pop()
          const answer = (stack.at(-1) ?? -1) + 1
          stack.push(i)
          return answer
        })
        .join(' ')
    },
  },
  {
    title: '한 줄 전시장',
    skill: '동적 계획법',
    tier: '기본',
    statement:
      '작품 N개를 원래 순서대로 전시하되 조명 간섭 때문에 원래 이웃한 두 작품을 동시에 고를 수 없다. 선택한 작품의 관람 점수 합을 최대화하라. 아무것도 고르지 않아도 된다.',
    constraints:
      '첫 줄은 N, 둘째 줄은 점수 N개다. 1 ≤ N ≤ 200,000. 점수는 −10,000 이상 10,000 이하의 정수다.',
    sample: '5\n-4 6 9 8 2',
    output: '14',
    hint: '마지막 작품을 선택한 경우와 선택하지 않은 경우를 나누자.',
    solution:
      'i번째까지의 최댓값은 i−1번째까지의 답과 i−2번째까지의 답에 현재 점수를 더한 값 중 큰 쪽이다. 시작값은 0이고 직전 두 상태만 저장한다. O(N).',
    generate: () => '14\n' + list(14, () => int(19) - 7).join(' '),
    solve: (input) => {
      let p = 0,
        q = 0
      for (const v of ints(input).slice(1)) [p, q] = [q, Math.max(q, p + v)]
      return String(q)
    },
  },
  {
    title: '방송 파일 나누기',
    skill: '이분 탐색',
    tier: '도전',
    statement:
      '녹음 조각 N개를 주어진 순서대로 최대 M개의 파일에 넣는다. 한 조각을 나눌 수 없고 각 파일에는 연속된 조각만 담을 수 있다. 가장 긴 파일의 재생 시간을 최소화했을 때 그 시간을 구하라.',
    constraints:
      '첫 줄은 N M, 둘째 줄은 각 조각의 길이 N개다. 1 ≤ M ≤ N ≤ 100,000. 각 길이는 1 이상 10,000 이하의 정수다.',
    sample: '5 2\n2 3 1 4 2',
    output: '6',
    hint: '한 파일이 X초 이하여야 한다면 최소 파일 수를 쉽게 계산할 수 있다.',
    solution:
      '길이 제한 X 아래에서 다음 조각이 들어갈 때까지 한 파일에 채운다. 결과 파일 수가 M 이하인 X 중 최솟값을 가장 긴 조각과 전체 길이 합 사이에서 이분 탐색한다. 시간은 O(N log 합).',
    generate: () => '10 3\n' + list(10, () => int(12)).join(' '),
    solve: (input) => {
      const [, m, ...a] = ints(input)
      let lo = a.reduce((a, b) => Math.max(a, b), 0),
        hi = a.reduce((s, x) => s + x, 0)
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2)
        let used = 0,
          count = 1
        for (const n of a) {
          if (used + n > mid) {
            used = 0
            count++
          }
          used += n
        }
        if (count <= m) hi = mid
        else lo = mid + 1
      }
      return String(lo)
    },
  },
  {
    title: '이어지는 등불',
    skill: '그래프 탐색',
    tier: '기본',
    statement:
      'N행 M열 벽에 등불이 켜진 칸은 1, 꺼진 칸은 0으로 적었다. 상하좌우로 이웃한 켜진 등불을 하나의 무리로 본다. 무리 개수와 가장 큰 무리의 칸 수를 출력하라. 모두 꺼졌다면 0 0을 출력한다.',
    constraints: '첫 줄은 N M, 다음 N줄에는 띄어쓰기 없이 숫자 M개가 주어진다. 1 ≤ N, M ≤ 500.',
    sample: '3 4\n1100\n0101\n0011',
    output: '2 3',
    hint: '방문하지 않은 1을 찾을 때마다 탐색이 한 번 시작된다.',
    solution:
      '모든 칸을 순회하며 아직 방문하지 않은 1에서 큐를 이용해 탐색한다. 큐에 넣는 순간 방문 처리하고 이번에 방문한 칸 수로 최댓값을 갱신한다. O(NM).',
    generate: () =>
      '5 7\n' + Array.from({ length: 5 }, () => list(7, () => int(2) - 1).join('')).join('\n'),
    solve: (input) => {
      const a = input
        .split('\n')
        .slice(1)
        .map((row) => [...row])
      let count = 0,
        max = 0
      for (let i = 0; i < a.length; i++)
        for (let j = 0; j < a[i].length; j++)
          if (a[i][j] === '1') {
            count++
            const q = [[i, j]]
            a[i][j] = '0'
            for (const [x, y] of q)
              for (const [r, c] of [
                [x - 1, y],
                [x + 1, y],
                [x, y - 1],
                [x, y + 1],
              ])
                if (a[r]?.[c] === '1') {
                  a[r][c] = '0'
                  q.push([r, c])
                }
            max = Math.max(max, q.length)
          }
      return count + ' ' + max
    },
  },
  {
    title: '사진 인화 주문',
    skill: '동적 계획법',
    tier: '응용',
    statement:
      '인화권 한 장으로 종류에 따라 사진을 몇 장씩 인화할 수 있다. 각 종류의 인화권을 몇 번이든 살 수 있을 때 정확히 K장을 인화하려면 최소 몇 장의 인화권이 필요한가? 불가능하면 -1을 출력하라.',
    constraints:
      '첫 줄은 종류 수 N과 목표 K, 다음 줄은 인화권 한 장당 가능한 수량 N개다. 1 ≤ N ≤ 40, 1 ≤ K ≤ 10,000. 수량은 1부터 10,000까지의 정수다.',
    sample: '3 13\n4 6 7',
    output: '2',
    hint: '마지막으로 사용한 인화권을 하나씩 가정해 보자.',
    solution:
      'dp[0]을 0으로, 나머지를 무한대로 초기화한다. 목표 i를 1부터 늘리며 모든 수량 v ≤ i에 대해 dp[i−v]+1의 최솟값을 취한다. 끝까지 무한대라면 만들 수 없다. O(NK).',
    generate: () => '4 ' + (int(40) + 9) + '\n' + list(4, () => int(12) + 1).join(' '),
    solve: (input) => {
      const [, k, ...a] = ints(input),
        dp = Array(k + 1).fill(Infinity)
      dp[0] = 0
      for (let i = 1; i <= k; i++) for (const v of a) if (i >= v) dp[i] = Math.min(dp[i], dp[i - v] + 1)
      return String(Number.isFinite(dp[k]) ? dp[k] : -1)
    },
  },
  {
    title: '느린 구간 찾기',
    skill: '두 포인터',
    tier: '응용',
    statement:
      '도심 노선의 각 구간을 지나는데 걸린 시간이 주어진다. 연속한 구간의 시간 합이 적어도 S가 되게 고를 때 필요한 최소 구간 수를 구하라. 그런 선택이 없으면 0을 출력한다.',
    constraints:
      '첫 줄은 N S, 둘째 줄은 소요 시간 N개다. 1 ≤ N ≤ 200,000, 1 ≤ S ≤ 10억. 각 시간은 1 이상 10,000 이하 정수다.',
    sample: '6 11\n2 4 3 5 1 2',
    output: '3',
    hint: '모든 소요 시간이 양수라서 왼쪽을 좁히면 합도 항상 줄어든다.',
    solution:
      '오른쪽 끝을 한 칸씩 늘려 합을 더한다. 합이 목표 이상인 동안 길이의 최솟값을 기록하고 왼쪽을 좁힌다. 두 끝이 뒤로 가지 않으므로 O(N).',
    generate: () => '15 ' + (int(25) + 8) + '\n' + list(15, () => int(8)).join(' '),
    solve: (input) => {
      const [n, s, ...a] = ints(input)
      let l = 0,
        sum = 0,
        best = n + 1
      a.forEach((x, r) => {
        sum += x
        while (sum >= s) {
          best = Math.min(best, r - l + 1)
          sum -= a[l++]
        }
      })
      return String(best === n + 1 ? 0 : best)
    },
  },
  {
    title: '나무 표찰 배열',
    skill: '이분 탐색',
    tier: '도전',
    statement:
      '산책길의 표찰 N개 중 일부만 남기되 순서는 바꿀 수 없다. 남은 높이가 엄격하게 증가하도록 할 때 남길 수 있는 최대 개수를 구하라.',
    constraints: '첫 줄은 N, 둘째 줄은 높이 N개다. 1 ≤ N ≤ 300,000. 높이는 1부터 10억까지의 정수다.',
    sample: '7\n4 2 2 7 3 5 9',
    output: '4',
    hint: '길이가 같은 증가 부분 수열 중에서는 마지막 수가 작을수록 연장하기 좋다.',
    solution:
      '길이별 가능한 최소 마지막 수를 정렬된 배열에 기록한다. 새 높이 이상인 첫 원소를 찾아 교체하고 없으면 뒤에 추가한다. 같은 높이는 기존 원소를 바꾸므로 길이를 늘리지 않는다. O(N log N).',
    generate: () => '15\n' + list(15, () => int(21)).join(' '),
    solve: (input) => {
      const tails: number[] = []
      for (const x of ints(input).slice(1)) {
        let l = 0,
          r = tails.length
        while (l < r) {
          const k = (l + r) >> 1
          if (tails[k] < x) l = k + 1
          else r = k
        }
        tails[l] = x
      }
      return String(tails.length)
    },
  },
  {
    title: '다음 셔틀까지',
    skill: '최단 경로',
    tier: '도전',
    statement:
      '정류장 1에서 출발해 정류장 N까지 이동한다. 두 정류장을 양방향으로 잇는 노선마다 시간이 다르고 환승 시간은 없다. 걸리는 최소 시간을 출력하라. 갈 수 없으면 -1이다.',
    constraints:
      '첫 줄은 정류장 수 N과 노선 수 M이다. 다음 M줄에는 서로 다른 두 정류장 번호와 소요 시간이 주어진다. 2 ≤ N ≤ 20,000, 0 ≤ M ≤ 100,000, 소요 시간은 1부터 1,000까지의 정수다.',
    sample: '4 4\n1 4 8\n1 2 3\n2 3 1\n3 4 2',
    output: '6',
    hint: '경유 횟수가 적은 경로가 항상 빠르지는 않다. 현재까지 시간이 가장 작은 정류장부터 살펴보자.',
    solution:
      '1번까지의 거리를 0으로 두고 다익스트라 알고리즘을 사용한다. 최소 힙에서 꺼낸 거리가 이미 알려진 거리보다 크면 건너뛴다. 간선을 따라 더 짧은 거리를 찾을 때마다 갱신한다. O((N+M) log(N+M)).',
    generate: () =>
      '6 9\n' +
      [
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 6],
        [1, 4],
        [2, 5],
        [3, 6],
        [2, 4],
      ]
        .map(([u, v]) => u + ' ' + v + ' ' + int(19))
        .join('\n'),
    solve: (input) => {
      const [first, ...lines] = input.trim().split('\n')
      const [n] = ints(first),
        graph = Array.from({ length: n + 1 }, () => [] as number[][])
      for (const line of lines) {
        const [i, j, c] = ints(line)
        graph[i].push([j, c])
        graph[j].push([i, c])
      }
      const dist = Array(n + 1).fill(Infinity),
        heap = [[0, 1]]
      dist[1] = 0
      while (heap.length) {
        const [d, u] = heap[0],
          tail = heap.pop()!
        if (heap.length) {
          let i = 0
          while (i * 2 + 1 < heap.length) {
            let child = i * 2 + 1
            if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child++
            if (heap[child][0] >= tail[0]) break
            heap[i] = heap[child]
            i = child
          }
          heap[i] = tail
        }
        if (d !== dist[u]) continue
        for (const [v, w] of graph[u])
          if (d + w < dist[v]) {
            dist[v] = d + w
            let i = heap.length
            while (i > 0 && heap[(i - 1) >> 1][0] > d + w) {
              heap[i] = heap[(i - 1) >> 1]
              i = (i - 1) >> 1
            }
            heap[i] = [d + w, v]
          }
      }
      return String(Number.isFinite(dist[n]) ? dist[n] : -1)
    },
  },
]
export function fromBook(id: number): { problem: Problem; expected: string } {
  const e = book[-id - 1]
  if (!e) throw new ProblemError('등록되지 않은 연습 문제입니다.', 404)
  const input = e.generate()
  return {
    problem: {
      source: 'workbook',
      problemId: id,
      titleKo: e.title,
      tier: e.tier,
      tags: [e.skill],
      exercise: {
        statement: e.statement,
        constraints: e.constraints,
        sampleInput: e.sample,
        sampleOutput: e.output,
        hint: e.hint,
        input,
      },
    },
    expected: e.solve(input),
  }
}
export function normalize(answer: string) {
  return answer.trim().split(/\s+/).join(' ')
}
