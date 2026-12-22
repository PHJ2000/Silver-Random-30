import { z } from 'zod'
import type { Problem, Reveal, Run, RunResult, Verdict } from '../../../shared/types.js'
import { ProblemError } from '../errors.js'
import { book, normalize } from '../workbook.js'
import { calculateRunPoints } from '../utils/scoring.js'

export type Row = {
  id: string
  owner: string
  version: number
  draw: string
  problem: number
  content: string
  expected: string | null
  handle: string
  name: string
  sharing: number
  notifications: number
  started: number
  ended: number | null
  duration: number
  deadline: number | null
  remaining: number
  reveals: string
  notes: string
  bookmark: number
  result: RunResult | null
  verdict: Verdict | null
  points: number
  notified: number
}
const notes = z.string().max(2000)
const version = z.number().int().positive()
export const actions = z.discriminatedUnion('type', [
  z.object({ version, type: z.enum(['pause', 'resume', 'reset']) }),
  z.object({ version, type: z.literal('extend'), minutes: z.number().int().min(1).max(30) }),
  z.object({ version, type: z.literal('reveal'), part: z.enum(['tier', 'tags', 'hint']) }),
  z.object({
    version,
    type: z.literal('finish'),
    result: z.enum(['failed', 'partial', 'solved']),
    answer: z.string().max(1500).optional(),
    notes,
  }),
  z.object({ version, type: z.literal('sync'), notes }),
  z.object({ version, type: z.literal('save'), bookmark: z.boolean(), notes }),
  z.object({ version, type: z.literal('unshare') }),
])
export type Action = z.infer<typeof actions>

export function left(row: Row, now: number) {
  return row.deadline == null
    ? row.remaining
    : Math.min(row.duration * 1000, Math.max(0, row.deadline - now))
}
export function view(row: Row, now = Date.now()): Run {
  const problem = JSON.parse(row.content) as Problem
  const done = row.ended != null
  return {
    id: row.id,
    version: row.version,
    problem,
    handle: row.handle,
    name: row.name,
    sharing: !!row.sharing,
    notifications: !!row.notifications,
    startedAt: row.started,
    endedAt: row.ended,
    durationSec: row.duration,
    deadline: row.deadline,
    remaining: left(row, now),
    reveals: JSON.parse(row.reveals),
    notes: row.notes,
    result: row.result,
    verdict: row.verdict,
    points: row.points,
    bookmark: !!row.bookmark,
    ...(done && row.expected !== null
      ? { answer: row.expected, explanation: book[-row.problem - 1]?.solution }
      : {}),
  }
}

// Keep the clock and verified progress explicit. A repeated reveal is a no-op
// and must not advance the version or overwrite another tab's newer changes.
export function transition(
  current: Readonly<Row>,
  action: Action,
  now: number,
  synced?: 'partial' | 'solved',
): Row | null {
  const row = { ...current }
  if (row.version !== action.version)
    throw new ProblemError('다른 창에서 변경했습니다. 최신 기록을 확인하세요.', 409)
  row.remaining = left(row, now)
  const reveals = JSON.parse(row.reveals) as Reveal[]
  if (row.ended !== null && action.type !== 'save' && action.type !== 'unshare')
    throw new ProblemError('이미 마친 풀이입니다.', 409)
  switch (action.type) {
    case 'pause':
      if (!row.deadline || !row.remaining)
        throw new ProblemError('진행 중일 때만 잠시 멈출 수 있습니다.', 409)
      row.deadline = null
      row.sharing = 0
      break
    case 'resume':
      if (row.deadline || !row.remaining)
        throw new ProblemError('일시 정지한 풀이만 재개할 수 있습니다.', 409)
      row.deadline = now + row.remaining
      break
    case 'extend': {
      const sec = action.minutes * 60
      if (row.duration + sec > 4 * 3600) throw new ProblemError('최대 4시간까지 연장할 수 있습니다.')
      row.remaining += sec * 1000
      row.duration += sec
      if (row.deadline) row.deadline = now + row.remaining
      row.sharing = 0
      break
    }
    case 'reset':
      row.deadline = null
      row.remaining = row.duration * 1000
      row.sharing = 0
      break
    case 'reveal':
      if (reveals.includes(action.part)) return null
      reveals.push(action.part)
      row.reveals = JSON.stringify(reveals)
      break
    case 'save':
      row.notes = action.notes
      row.bookmark = Number(action.bookmark)
      break
    case 'unshare':
      row.sharing = 0
      row.notifications = 0
      break
    case 'sync':
    case 'finish': {
      if (action.type === 'sync' && !synced) throw new ProblemError('제출 확인에 실패했습니다.', 503)
      const result = action.type === 'finish' ? action.result : synced!
      if (
        row.expected != null &&
        result === 'solved' &&
        (action.type !== 'finish' || normalize(action.answer || '') !== normalize(row.expected))
      )
        throw new ProblemError('검산 결과가 다릅니다. 입력과 출력 형식을 다시 확인하세요.', 422)
      if (!row.remaining) row.sharing = 0
      row.ended = now
      row.deadline = null
      row.notes = action.notes
      row.result = result
      row.verdict = synced
        ? 'solved.ac'
        : result === 'solved' && row.expected != null
          ? 'checked'
          : 'manual'
      row.points = calculateRunPoints({
        result,
        timeRemainingSec: Math.floor(row.remaining / 1000),
        revealsUsed: reveals.filter((r) => r !== 'tier').length,
      })
      break
    }
  }

  return row
}
