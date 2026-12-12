import { randomInt } from 'node:crypto'
import { z } from 'zod'
import type { Problem } from '../../../shared/types.js'
import { ProblemError } from '../errors.js'
export const handle = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_]{0,30}$/)
const tag = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_]{1,50}$/)
export const filters = z.object({
  handle: handle.default(''),
  language: z.enum(['ko', 'any']).default('ko'),
  excludeSolved: z.boolean().default(true),
  excludeTried: z.boolean().default(true),
  includeTags: z.array(tag).max(6).default([]),
  excludeTags: z.array(tag).max(6).default([]),
})
type Filters = z.infer<typeof filters>
export function buildSolvedAcQuery(data: Filters) {
  const tokens = ['*s']
  if (data.handle) {
    if (data.excludeSolved) tokens.push('-@' + data.handle)
    if (data.excludeTried) tokens.push('-t@' + data.handle)
  }
  if (data.language === 'ko') tokens.push('%ko')
  tokens.push(...data.includeTags.map((t) => '#' + t), ...data.excludeTags.map((t) => '-#' + t))
  return tokens.join(' ')
}
const search = z.object({
  count: z.number().int().min(0).max(10000000),
  items: z
    .array(
      z.object({
        problemId: z.number().int().positive(),
        titleKo: z.string().min(1).max(300),
        level: z.number().int(),
        tags: z
          .array(
            z.object({
              key: z.string(),
              displayNames: z.array(z.object({ language: z.string(), name: z.string() })).optional(),
            }),
          )
          .default([]),
        acceptedUserCount: z.number().optional(),
        isSolvable: z.boolean().optional(),
      }),
    )
    .max(200),
})
export async function pageFor(query: string, page: number) {
  const qs = new URLSearchParams({ query, page: String(page) })
  for (let attempt = 0; attempt < 3; attempt++) {
    let status = 0
    try {
      const response = await fetch('https://solved.ac/api/v3/search/problem?' + qs, {
        headers: { Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(4500),
      })
      status = response.status
      if (response.ok) {
        const data = search.safeParse(await response.json())
        if (data.success) return data.data
        break
      }
      await response.body?.cancel()
    } catch {
      /* Do not forward response bodies, handles or request URLs to logs. */
    }
    if (status >= 400 && status < 500 && status !== 429) break
    if (attempt < 2) await new Promise((r) => setTimeout(r, 350 * 2 ** attempt))
  }
  throw new ProblemError(
    'solved.ac에 연결할 수 없습니다. 잠시 후 다시 시도하거나 연습장 또는 백준 번호를 선택하세요.',
    503,
  )
}

export function boj(id: number) {
  return 'https://www.acmicpc.net/problem/' + id
}
export async function sampleRandomProblem(
  input: Filters,
  avoid: number[],
  pick = randomInt as (max: number) => number,
) {
  const query = buildSolvedAcQuery(input)
  const first = await pageFor(query, 1)
  const width = first.items.length
  if (!first.count || !width) throw new ProblemError('후보가 없습니다. 필터를 조정하세요.', 404)
  const loaded = new Map([[1, first]])
  const skipped = new Set(avoid)
  // The server decides page size. Draw an index over the result, not over a single page.
  const indexes = new Set<number>()
  for (let attempts = 0; attempts < 32 && indexes.size < first.count; attempts++) {
    const index = pick(first.count)
    if (indexes.has(index)) continue
    indexes.add(index)
    const page = Math.floor(index / width) + 1
    if (!loaded.has(page)) {
      if (loaded.size >= 4) break
      loaded.set(page, await pageFor(query, page))
    }
    const item = loaded.get(page)!.items[index % width]
    if (
      !item ||
      item.isSolvable === false ||
      item.level < 6 ||
      item.level > 10 ||
      skipped.has(item.problemId)
    )
      continue
    const problem: Problem = {
      source: 'solved.ac',
      problemId: item.problemId,
      titleKo: item.titleKo,
      tier: 'Silver ' + ['V', 'IV', 'III', 'II', 'I'][item.level - 6],
      tags: item.tags.map((t) => t.displayNames?.find((n) => n.language === 'ko')?.name || t.key),
      solvedCount: item.acceptedUserCount,
      bojUrl: boj(item.problemId),
    }
    return { problem, totalCount: first.count }
  }
  throw new ProblemError(
    '최근 문제를 제외한 후보를 찾지 못했습니다. 설정에서 최근 목록을 비우거나 필터를 조정하세요.',
    404,
  )
}
