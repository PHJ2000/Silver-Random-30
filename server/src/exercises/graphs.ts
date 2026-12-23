import { type Exercise, int, list, ints } from './exercise.js'

export const lights: Exercise = {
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
  drills: [
    {
      title: '모두 꺼진 벽',
      input: '2 3\n000\n000',
      why: '탐색을 시작할 칸이 하나도 없습니다. 무리 개수와 최대 크기를 모두 0으로 둡니다.',
    },
    {
      title: '대각선으로만 접촉',
      input: '3 3\n100\n010\n001',
      why: '대각선은 이웃이 아닙니다. 각각 한 칸씩인 세 무리입니다.',
    },
    {
      title: '가운데가 빈 고리',
      input: '3 3\n111\n101\n111',
      why: '가운데를 돌아 모든 등불로 갈 수 있습니다. 켜진 여덟 칸은 한 무리입니다.',
    },
  ],
  generate: () => '5 7\n' + Array.from({ length: 5 }, () => list(7, () => int(2) - 1).join('')).join('\n'),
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
}

export const shuttle: Exercise = {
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
  drills: [
    { title: '노선이 없는 경우', input: '2 0', why: '다른 정류장으로 갈 노선이 없으므로 -1입니다.' },
    {
      title: '반대 방향의 노선',
      input: '3 2\n2 1 4\n3 2 3',
      why: '모든 노선은 양방향입니다. 1 → 2 → 3으로 7이 걸립니다.',
    },
    {
      title: '두 번 도착하는 정류장',
      input: '4 4\n1 2 9\n1 3 2\n3 2 1\n2 4 2',
      why: '2번까지 9보다 짧은 경로가 있습니다. 1 → 3 → 2 → 4로 이동하면 5입니다.',
    },
  ],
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
}
