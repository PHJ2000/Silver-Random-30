import { type Exercise, int, list, ints } from './exercise.js'

export const library: Exercise = {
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
  drills: [
    {
      title: '최대 합이 여러 곳',
      input: '5 2\n3 5 1 5 3',
      why: '맨 앞과 맨 뒤 두 책상의 합이 모두 8입니다. 합이 같으면 첫 번째 구간을 유지하세요.',
    },
    {
      title: '전체가 한 구간',
      input: '4 4\n4 0 2 3',
      why: '선택 가능한 시작점은 1뿐입니다. 처음 계산한 합 9도 후보에 넣으세요.',
    },
    {
      title: '맨 마지막 책상',
      input: '4 1\n0 0 0 7',
      why: '한 책상만 고르므로 각 값이 구간의 합입니다. 4번 책상까지 살펴보세요.',
    },
  ],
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
}

export const points: Exercise = {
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
  drills: [
    {
      title: '연속된 0',
      input: '3 0\n0 0 0',
      why: '길이별로 3개, 2개, 1개입니다. 하루도 고르지 않는 구간은 세지 않습니다.',
    },
    {
      title: '처음부터 더한 기간',
      input: '4 5\n2 3 -1 1',
      why: '1~2일과 1~4일입니다. 첫날 직전의 누적 합 0을 한 번 기록하세요.',
    },
    {
      title: '음수 목표',
      input: '4 -2\n-2 1 -1 -2',
      why: '1일, 1~3일, 2~4일, 4일이 해당합니다. 누적 합이 작아지는 경우도 있습니다.',
    },
  ],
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
}

export const stage: Exercise = {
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
  drills: [
    {
      title: '같은 키 세 명',
      input: '3\n155 155 155',
      why: '같은 키는 더 큰 사람에 해당하지 않습니다. 세 사람 모두 앞에 조건을 만족하는 사람이 없습니다.',
    },
    {
      title: '낮은 사람 뒤의 시야',
      input: '5\n180 140 150 170 160',
      why: '3번과 4번은 중간 사람을 넘어 1번을 찾습니다. 5번에게는 바로 앞의 4번이 더 가깝습니다.',
    },
    {
      title: '앞사람보다 크거나 같을 때',
      input: '4\n130 170 180 180',
      why: '앞의 모든 사람이 자신보다 작거나 같습니다. 맨 마지막 두 사람의 키도 같습니다.',
    },
  ],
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
}

export const slow: Exercise = {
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
  drills: [
    {
      title: '전체를 더해도 부족',
      input: '3 9\n1 3 4',
      why: '세 구간의 합도 8입니다. 달성할 수 없을 때의 출력은 0입니다.',
    },
    {
      title: '마지막 구간 하나',
      input: '4 7\n2 1 3 7',
      why: '마지막 한 구간만으로 정확히 7입니다. 앞을 충분히 줄였는지 확인하세요.',
    },
    {
      title: '목표를 넘어도 가능',
      input: '4 10\n2 6 5 1',
      why: '가운데 두 구간의 합은 11입니다. 정확히 10일 필요는 없습니다.',
    },
  ],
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
}
