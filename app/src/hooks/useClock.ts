import { useEffect, useState, useRef } from 'react'
import type { Practice } from './usePractice'
import { api } from '../utils/api'
import { left, display } from '../utils/time'
import { playAlarm } from '../utils/alarm'
import { notifyTimerFinished } from '../utils/notifications'

export function useClock({ state, settings }: Practice) {
  const run = state?.active,
    anchor = state?.anchor ?? 0
  const [now, setNow] = useState(() => performance.now())
  const last = useRef('')
  useEffect(() => {
    setNow(performance.now())
    if (!run?.deadline) return
    const id = window.setInterval(() => setNow(performance.now()), 250)
    return () => clearInterval(id)
  }, [run?.deadline, anchor])
  const ms = run ? left(run, now + anchor) : settings.defaultDurationMin * 60000
  const label = display(ms)
  useEffect(() => {
    document.title = run
      ? label + ' · ' + run.problem.titleKo + ' | 실랜디 30'
      : '실랜디 30 · 알고리즘 연습장'
  }, [label, run])
  const threshold = run?.deadline
    ? ms === 0
      ? 'end'
      : ms <= 300000 && run.durationSec > 300
        ? 'five'
        : ''
    : ''
  useEffect(() => {
    if (!run || !threshold) return
    const key = run.id + '-' + run.deadline + '-' + threshold
    if (key === last.current) return
    last.current = key
    if (run.notifications) void api('runs/' + run.id + '/notice', {}).catch(() => undefined)
    if (threshold !== 'end') return
    const ring = () => {
      try {
        if (localStorage.getItem('solandi:alarm') === key) return
        localStorage.setItem('solandi:alarm', key)
      } catch {
        /* alarm still works without storage */
      }
      if (settings.sound) playAlarm(settings.volume)
      if (settings.desktop) notifyTimerFinished()
    }
    if (navigator.locks) void navigator.locks.request('solandi:alarm', ring)
    else ring()
  }, [run, threshold, settings])
  return ms
}
