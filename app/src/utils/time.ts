import type { Run } from 'shared/types'
type Clock = Pick<Run, 'remaining' | 'durationSec' | 'deadline'>
export function left(run: Clock, now: number) {
  if (run.deadline === null) return run.remaining
  return Math.min(run.durationSec * 1000, Math.max(0, run.deadline - now))
}
const shownSeconds = (ms: number) => Math.max(0, Math.ceil(ms / 1000))
export function timeChange(previous: number, selected: number) {
  const delta = shownSeconds(selected) - shownSeconds(previous)
  return delta === 0 ? '같음' : display(Math.abs(delta) * 1000) + (delta > 0 ? ' 증가' : ' 감소')
}
export function display(ms: number) {
  const seconds = shownSeconds(ms)
  return [Math.floor(seconds / 60), seconds % 60].map((v) => String(v).padStart(2, '0')).join(':')
}
export function day(date: string, n: number) {
  const epoch = Date.parse(date + 'T00:00:00Z')
  return new Date(epoch + n * 86400000).toISOString().slice(0, 10)
}
export function stamp(epoch: number, timezone: string) {
  return new Intl.DateTimeFormat('ko', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timezone,
  }).format(epoch)
}
