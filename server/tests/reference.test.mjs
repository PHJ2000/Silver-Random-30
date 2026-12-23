import test from 'node:test'
import assert from 'node:assert/strict'
import { book } from '../dist/workbook.js'

// 검산에 쓰는 작은 입력을 완전 탐색 등으로 한 번 더 계산한다.
const array = (n) => Array.from({ length: n }, (_, i) => i)
const sum = (a) => a.reduce((s, v) => s + v, 0)
const brute = [
  ([, k, ...a]) => {
    const totals = array(a.length - k + 1).map((i) => sum(a.slice(i, i + k)))
    const max = Math.max(...totals)
    return max + ' ' + (totals.indexOf(max) + 1)
  },
  (_, rows) => {
    const choose = (last) => Math.max(0, ...rows.filter(([s]) => s >= last).map(([, e]) => 1 + choose(e)))
    return choose(0)
  },
  (_, rows) => Math.max(...rows.map(([at]) => rows.filter(([s, e]) => s <= at && at < e).length)),
  ([, k, ...a]) => sum(a.map((_, i) => array(i + 1).filter((j) => sum(a.slice(j, i + 1)) === k).length)),
  ([, ...a]) => a.map((h, i) => a.slice(0, i).findLastIndex((x) => x > h) + 1).join(' '),
  ([, ...a]) => {
    let best = 0
    for (let mask = 1; mask < 2 ** a.length; mask++) {
      if (mask & (mask << 1)) continue
      best = Math.max(best, sum(a.filter((_, j) => mask & (1 << j))))
    }
    return best
  },
  ([, m, ...a]) => {
    const cut = (start, budget) => {
      if (budget === 1) return sum(a.slice(start))
      return Math.min(
        ...array(a.length - start).map((i) =>
          Math.max(sum(a.slice(start, start + i + 1)), cut(start + i + 1, budget - 1)),
        ),
      )
    }
    return cut(0, m)
  },
  (_, __, raw) => {
    const coords = raw
      .split('\n')
      .slice(1)
      .flatMap((row, i) => [...row].flatMap((c, j) => (c === '1' ? [i * 1000 + j] : [])))
    const groups = new Map(coords.map((id) => [id, id]))
    for (const id of coords)
      for (const d of [1, 1000]) {
        if (!groups.has(id + d)) continue
        const old = groups.get(id + d)
        for (const [p, g] of groups) if (g === old) groups.set(p, groups.get(id))
      }
    const distinct = new Set(groups.values())
    return (
      distinct.size +
      ' ' +
      Math.max(0, ...[...distinct].map((g) => coords.filter((p) => groups.get(p) === g).length))
    )
  },
  ([, k, ...a]) => {
    let options = new Set([0])
    for (let used = 1; options.size; used++) {
      const next = new Set([...options].flatMap((v) => a.map((x) => v + x).filter((v) => v <= k)))
      if (next.has(k)) return used
      options = next
    }
    return -1
  },
  ([n, k, ...a]) => {
    for (let len = 1; len <= n; len++)
      if (array(n - len + 1).some((i) => sum(a.slice(i, i + len)) >= k)) return len
    return 0
  },
  ([, ...a]) => {
    const endings = []
    for (let i = 0; i < a.length; i++)
      endings[i] = 1 + Math.max(0, ...endings.filter((_, j) => a[j] < a[i]))
    return Math.max(...endings)
  },
  ([n], edges) => {
    const lengths = array(n).map((i) => array(n).map((j) => (i === j ? 0 : Infinity)))
    for (let [a, b, c] of edges) {
      a--
      b--
      lengths[a][b] = lengths[b][a] = Math.min(lengths[a][b], c)
    }
    for (const k of array(n))
      for (const i of array(n))
        for (const j of array(n)) lengths[i][j] = Math.min(lengths[i][j], lengths[i][k] + lengths[k][j])
    return isFinite(lengths[0][n - 1]) ? lengths[0][n - 1] : -1
  },
]
const edges = [
  '1 1\n0',
  '3\n0 2\n0 2\n2 3',
  '3\n0 1\n1 2\n2 3',
  '4 0\n0 0 0 0',
  '3\n155 155 155',
  '4\n-1 -1 -2 -3',
  '2 2\n3 7',
  '1 3\n000',
  '1 1\n2',
  '2 10\n1 2',
  '3\n3 3 3',
  '3 0',
]
book.forEach((e, i) =>
  test(e.title + ' · 독립 풀이와 대조', () => {
    assert.equal(e.drills.length, 3)
    assert.equal(new Set(e.drills.map((d) => d.input)).size, 3)
    for (const input of [
      e.sample,
      edges[i],
      ...e.drills.map((d) => d.input),
      ...array(30).map(() => e.generate()),
    ]) {
      const ints = (v) => v.split(/\s+/).map(Number)
      const reference = brute[i](ints(input), input.split('\n').slice(1).map(ints), input)
      assert.equal(e.solve(input), String(reference), input)
    }
  }),
)
