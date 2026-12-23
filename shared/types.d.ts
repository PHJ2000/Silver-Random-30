export type RunResult = 'solved' | 'failed' | 'partial'
export type Source = 'workbook' | 'manual' | 'solved.ac'
export type Verdict = 'checked' | 'manual' | 'solved.ac'
export type Reveal = 'tier' | 'tags' | 'hint'
export interface Problem {
  studyDay?: string
  problemId: number
  source: Source
  titleKo: string
  tier?: string
  tags: string[]
  solvedCount?: number
  bojUrl?: string
  exercise?: {
    statement: string
    constraints: string
    sampleInput: string
    sampleOutput: string
    hint: string
    input: string
  }
}
export interface Run {
  id: string
  version: number
  problem: Problem
  handle: string
  name: string
  notifications: boolean
  sharing: boolean
  startedAt: number
  endedAt: number | null
  durationSec: number
  deadline: number | null
  remaining: number
  reveals: Reveal[]
  notes: string
  result: RunResult | null
  verdict: Verdict | null
  points: number
  bookmark: boolean
  explanation?: string
  answer?: string
}
export interface AttemptHistory {
  total: number
  solved: number
  withoutHint: number
  page: number
  pages: number
  items: {
    number: number
    endedAt: number
    result: RunResult
    verdict: Verdict
    usedMs: number
    hint: boolean
    bookmark: boolean
  }[]
}
export type Drill = { title: string; input: string }
export type DrillResult =
  | { status: 'different'; position: number; kind: 'value' | 'missing' | 'extra' }
  | { status: 'correct' | 'shown'; expected: string; why: string }

export type Session = {
  authorized: boolean
  requiresKey: boolean
  weeklyReport: boolean
  hasDiscordWebhook: boolean
  serverTime: number
  timezone: string
}
export interface Ranking {
  weekStart: string
  mine: boolean
  entries: { name: string; count: number; points: number; average: number; mine: boolean; manual: number }[]
}
export interface Draw {
  problem: Problem
  token: string
  totalCount: number
  repeated: boolean
}

export interface Daily {
  day: string
  nextDayAt: number
  title: string
  days: { day: string; result: RunResult | 'active' | null }[]
}
export interface PracticeSnapshot {
  daily: Daily
  active: Run | null
  draw: Draw | null
  review: Run | null
  book: Pick<Problem, 'titleKo' | 'problemId' | 'tier'>[]
  stats: { total: number; solved: number; points: number; marked: number }
  serverTime: number
}

export type StudyStage = 'due' | 'later' | 'mastered'
export type ReviewCause = 'partial' | 'failed' | 'hint' | 'marked'
export interface ReviewStep {
  id: string
  due: string | null
  passes: number
  cause: ReviewCause
  stage: StudyStage
}
export interface ReviewPlan {
  today: string
  counts: Record<StudyStage, number>
  items: ReviewStep[]
}
