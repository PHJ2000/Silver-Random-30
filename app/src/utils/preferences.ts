export const aliasPattern = /^[가-힣a-zA-Z0-9_-]{1,20}$/
export const handlePattern = /^[a-zA-Z0-9_]{0,30}$/
export const tagPattern = /^[a-zA-Z0-9_]{1,50}$/
export type Settings = {
  name: string
  bojHandle: string
  includeTags: string[]
  excludeTags: string[]
  excludeSolved: boolean
  excludeTried: boolean
  language: 'ko' | 'any'
  defaultDurationMin: number
  extendStepMin: number
  hideTier: boolean
  hideTags: boolean
  autoReveal: boolean
  autoStartOnOpen: boolean
  theme: 'system' | 'dark' | 'light'
  sound: boolean
  volume: number
  desktop: boolean
  sharing: boolean
  discord: boolean
  historyLimit: number
  recentProblemIds: number[]
}
const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const flag = (v: unknown, fallback = false) => (typeof v === 'boolean' ? v : fallback)
const string = (v: unknown, re: RegExp, fallback = '') =>
  typeof v === 'string' && re.test(v.trim()) ? v.trim() : fallback
const number = (v: unknown, low: number, high: number, fallback: number) =>
  typeof v === 'number' && v >= low && v <= high ? v : fallback
const tags = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.map((t) => string(t, tagPattern)).filter(Boolean))].slice(0, 6) : []
export function normalize(raw: unknown, external = false): Settings {
  const x = object(raw),
    meta = object(x.hideMeta),
    sound = object(x.sound)
  const limit = Math.round(number(x.historyLimit, 1, 200, 30))
  const list = Array.isArray(x.recentProblemIds) ? x.recentProblemIds : []
  return {
    name: string(x.name, aliasPattern, '연습생'),
    bojHandle: string(x.bojHandle, handlePattern),
    includeTags: tags(x.includeTags ?? x.queryBoostTags),
    excludeTags: tags(x.excludeTags),
    excludeSolved: flag(x.excludeSolved, true),
    excludeTried: flag(x.excludeTried, true),
    language: x.language === 'any' ? 'any' : 'ko',
    defaultDurationMin: Math.round(number(x.defaultDurationMin, 1, 180, 30)),
    extendStepMin: Math.round(number(x.extendStepMin, 1, 30, 5)),
    hideTier: flag(x.hideTier ?? meta.tier, true),
    hideTags: flag(x.hideTags ?? meta.tags, true),
    autoReveal: flag(x.autoReveal, true),
    autoStartOnOpen: flag(x.autoStartOnOpen, true),
    theme: x.theme === 'dark' || x.theme === 'light' ? x.theme : 'system',
    sound: flag(sound.enabled ?? x.sound, true),
    volume: number(sound.volume ?? x.volume, 0, 1, 0.38),
    desktop: !external && flag(x.desktop),
    sharing: !external && flag(x.sharing),
    discord: !external && flag(x.discord),
    historyLimit: limit,
    recentProblemIds: [
      ...new Set(list.filter((i) => Number.isInteger(i) && i !== 0 && i >= -12 && i <= 999999)),
    ].slice(0, limit),
  }
}
export function readSettings(source: string) {
  if (source.length > 65536) throw Error('설정 파일이 너무 큽니다.')
  let data: Record<string, unknown>
  try {
    data = object(JSON.parse(source))
  } catch {
    throw Error('설정 JSON을 확인하세요.')
  }
  if (typeof data.defaultDurationMin !== 'number') throw Error('실랜디 설정 파일을 선택하세요.')
  return normalize(data, true)
}
export function parseIds(raw: string) {
  if (!raw.trim()) throw Error('백준 문제 번호를 입력하세요.')
  const parts = raw.trim().split(/[\s,]+/)
  if (parts.length > 100 || parts.some((p) => !/^\d{1,6}$/.test(p) || !Number(p)))
    throw Error('1부터 999999까지 번호를 최대 100개 입력하세요.')
  return [...new Set(parts.map(Number))]
}
