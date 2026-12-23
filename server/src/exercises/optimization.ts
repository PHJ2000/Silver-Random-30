import { type Exercise, int, list, ints } from './exercise.js'

export const gallery: Exercise = {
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
  drills: [
    {
      title: '모두 음수',
      input: '3\n-9 -4 -2',
      why: '전시하지 않아도 되므로 최댓값은 0입니다. 첫 작품을 반드시 선택할 필요는 없습니다.',
    },
    {
      title: '큰 작품 하나와 양끝',
      input: '3\n6 10 6',
      why: '가운데 한 점은 10점이고 양쪽을 함께 고르면 12점입니다.',
    },
    {
      title: '중간을 건너뛰기',
      input: '6\n8 -9 -5 7 1 4',
      why: '1번, 4번, 6번을 고르면 19점입니다. 이웃하지 않으면 홀짝이 섞여도 됩니다.',
    },
  ],
  generate: () => '14\n' + list(14, () => int(19) - 7).join(' '),
  solve: (input) => {
    let p = 0,
      q = 0
    for (const v of ints(input).slice(1)) [p, q] = [q, Math.max(q, p + v)]
    return String(q)
  },
}

export const recordings: Exercise = {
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
  drills: [
    {
      title: '파일 한 개',
      input: '4 1\n1 2 3 4',
      why: '파일이 한 개라 모든 조각을 넣어야 합니다. 합이 바로 최장 시간입니다.',
    },
    {
      title: '모두 따로 보관',
      input: '3 3\n2 9 3',
      why: '9짜리 조각은 나눌 수 없습니다. 하나씩 담으면 하한 9를 달성합니다.',
    },
    {
      title: '평균보다 긴 파일',
      input: '5 2\n4 4 4 4 4',
      why: '두 파일 중 하나에는 최소 세 조각이 들어갑니다. 2개와 3개로 나누면 최장 시간은 12입니다.',
    },
  ],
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
}

export const photos: Exercise = {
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
  drills: [
    {
      title: '큰 수량부터 쓰면',
      input: '3 6\n1 3 4',
      why: '4장을 먼저 인화하면 1장짜리가 두 번 더 필요합니다. 3장짜리 두 번이면 충분합니다.',
    },
    {
      title: '딱 맞지 않는 목표',
      input: '2 7\n2 4',
      why: '어떤 조합도 짝수입니다. 정확히 7장을 만들 수 없어 -1을 출력합니다.',
    },
    {
      title: '같은 종류 여러 번',
      input: '2 12\n4 9',
      why: '9장을 인화하면 나머지 3장을 채울 수 없습니다. 4장짜리를 세 번 쓰세요.',
    },
  ],
  generate: () => '4 ' + (int(40) + 9) + '\n' + list(4, () => int(12) + 1).join(' '),
  solve: (input) => {
    const [, k, ...a] = ints(input),
      dp = Array(k + 1).fill(Infinity)
    dp[0] = 0
    for (let i = 1; i <= k; i++) for (const v of a) if (i >= v) dp[i] = Math.min(dp[i], dp[i - v] + 1)
    return String(Number.isFinite(dp[k]) ? dp[k] : -1)
  },
}

export const labels: Exercise = {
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
  drills: [
    {
      title: '높이가 같은 표찰',
      input: '4\n4 4 4 4',
      why: '엄격히 증가해야 하므로 같은 높이는 한 개만 남길 수 있습니다.',
    },
    { title: '처음 한 개 빼기', input: '5\n9 1 3 5 8', why: '9를 빼면 1, 3, 5, 8이 순서대로 증가합니다.' },
    {
      title: '작은 끝값으로 교체',
      input: '6\n1 5 2 2 3 4',
      why: '두 번째로 남길 값을 5에서 2로 낮추면 3과 4를 이을 수 있습니다. 2는 한 번만 사용합니다.',
    },
  ],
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
}
