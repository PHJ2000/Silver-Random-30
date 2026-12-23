import { useState, useEffect, useCallback, useRef } from 'react'
import type {
  Draw,
  PracticeSnapshot,
  Run,
  Session,
  Source,
  RunResult,
  Reveal,
  ReviewPlan,
} from 'shared/types'
import { api, ApiError, message } from '../utils/api'
import { usePrefs, remember } from '../store/settings'
import { clearPracticeTab, currentRun, rememberRun } from '../utils/continuity'
import { wakeAudio } from '../utils/alarm'

type Stats = PracticeSnapshot['stats']
type Action =
  | { type: 'pause' | 'resume' | 'reset' | 'unshare' }
  | { type: 'extend'; minutes: number }
  | { type: 'reveal'; part: Reveal }
  | { type: 'save'; notes: string; bookmark: boolean }
  | { type: 'sync'; notes: string }
  | { type: 'finish'; result: RunResult; notes: string; answer?: string }
export type History = { runs: Run[]; stats: Stats; filtered: number; plan?: ReviewPlan }
type Snapshot = Omit<PracticeSnapshot, 'review' | 'serverTime'> & { anchor: number }
type Change = { run: Run; serverTime: number }
const signal = 'solandi:change'
export function publish(reconnect = false) {
  try {
    localStorage.setItem(signal, (reconnect ? 'session:' : 'run:') + crypto.randomUUID())
  } catch {
    /* optional across tabs */
  }
}
export type Practice = ReturnType<typeof usePractice>

export function usePractice(config: Session) {
  const [state, setState] = useState<Snapshot>()
  const [completed, setCompleted] = useState<Run | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const sequence = useRef(0),
    locked = useRef(false),
    needsReload = useRef(false)
  const lastRun = useRef<string | null | undefined>(undefined)
  const track = useCallback((run: Run | null) => {
    lastRun.current = run?.id ?? null
    rememberRun(lastRun.current, !!run && !run.result)
  }, [])
  const [success, setSuccess] = useState('')
  const [offline, setOffline] = useState(false)
  const { settings } = usePrefs()
  const report = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) {
      setState(undefined)
      setCompleted(null)
      setError('연결이 만료됐습니다. 페이지를 새로고침해 다시 연결하세요.')
    } else setError(message(e))
  }, [])
  const reload = useCallback(async () => {
    const id = ++sequence.current
    if (lastRun.current === undefined) lastRun.current = currentRun()
    const reviewId = lastRun.current
    const before = performance.now()
    try {
      const { active, draw, stats, book, daily, serverTime, review } = await api<PracticeSnapshot>(
        'runs/workspace' + (reviewId ? '?review=' + encodeURIComponent(reviewId) : ''),
      )
      if (id !== sequence.current) return
      const anchor = serverTime - (before + performance.now()) / 2
      setState({ active, draw, stats, book, daily, anchor })
      track(active ?? review)
      setCompleted(review)
      setRevision((r) => r + 1)
      setOffline(false)
    } catch (e) {
      if (id !== sequence.current) return
      setOffline(true)
      report(e)
    }
  }, [report, track])
  useEffect(() => {
    const requestRefresh = () => {
      if (locked.current) needsReload.current = true
      else void reload()
    }
    const refresh = () => {
      if (document.visibilityState === 'visible') requestRefresh()
    }
    const restorePage = (event: PageTransitionEvent) => {
      if (event.persisted) requestRefresh()
    }
    const other = (event: StorageEvent) => {
      if (event.key !== signal) return
      if (event.newValue?.startsWith('session:')) {
        clearPracticeTab()
        location.reload()
        return
      }
      requestRefresh()
    }
    void reload()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pageshow', restorePage)
    window.addEventListener('online', refresh)
    window.addEventListener('storage', other)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', restorePage)
      window.removeEventListener('online', refresh)
      window.removeEventListener('storage', other)
    }
  }, [reload])
  useEffect(() => {
    if (!success) return
    const timer = setTimeout(() => setSuccess(''), 3500)
    return () => clearTimeout(timer)
  }, [success])
  const nextDay = state && !state.active ? state.daily.nextDayAt - state.anchor : undefined
  useEffect(() => {
    if (nextDay === undefined) return
    const timer = window.setTimeout(
      () => {
        if (locked.current) needsReload.current = true
        else void reload()
      },
      Math.max(1000, nextDay - performance.now() + 200),
    )
    return () => window.clearTimeout(timer)
  }, [nextDay, reload])
  const perform = async (work: () => Promise<void>, feedback = '') => {
    if (locked.current) return false
    locked.current = true
    ++sequence.current
    setError('')
    setBusy(true)
    setSuccess('')
    try {
      setOffline(false)
      await work()
      publish()
      setSuccess(feedback)
      return true
    } catch (e) {
      report(e)
      if (e instanceof ApiError) {
        if (e.status === 409 || e.status === 404) await reload()
        if (e.status === 0 || (e.status >= 500 && e.status !== 503)) setOffline(true)
      }
      return false
    } finally {
      setBusy(false)
      locked.current = false
      if (needsReload.current) {
        needsReload.current = false
        void reload()
      }
    }
  }
  const pick = (draw: Draw) => {
    setState((s) => s && { ...s, active: null, draw })
    track(null)
    remember(draw.problem.problemId)
    setCompleted(null)
  }
  const chooseDaily = () =>
    perform(async () => {
      if (!state || state.active) throw Error('연습장을 다시 동기화하세요.')
      pick(await api<Draw>('problems/daily', { day: state.daily.day, previous: state.draw?.token ?? null }))
    })
  const choose = (source: Source, ids: number[] = []) =>
    perform(async () => {
      const {
        bojHandle: handle,
        excludeSolved,
        excludeTried,
        language,
        includeTags,
        excludeTags,
        recentProblemIds: recent,
      } = settings
      const draw = await api<Draw>('problems/random', {
        source,
        ids,
        recent,
        filters: { handle, excludeSolved, excludeTried, language, includeTags, excludeTags },
      })
      pick(draw)
    })
  const apply = ({ run, serverTime }: Change) => {
    const anchor = serverTime - performance.now()
    track(run)
    setState((s) => s && { ...s, active: run.result ? null : run, draw: null, anchor })
    setCompleted(run.result ? run : null)
  }
  const start = () =>
    perform(async () => {
      if (!state?.draw) throw Error('시작할 문제를 선택하세요.')
      if (settings.sound) wakeAudio()
      apply(
        await api<Change>('runs', {
          token: state.draw.token,
          minutes: settings.defaultDurationMin,
          handle: settings.bojHandle,
          name: settings.name,
          sharing: settings.sharing,
          initialTags: !settings.hideTags,
          notifications: settings.discord && config.hasDiscordWebhook,
        }),
      )
    })
  const act = (run: Run, action: Action) =>
    perform(
      async () => {
        const change = await api<Change>('runs/' + run.id + '/actions', { ...action, version: run.version })
        if (run.result) {
          setCompleted((r) => (r?.id === run.id ? change.run : r))
        } else apply(change)
        if (change.run.result) await reload()
      },
      action.type === 'save'
        ? '메모와 복습 표시를 저장했습니다.'
        : action.type === 'unshare'
          ? '순위 공개와 추가 전송을 중단했습니다.'
          : '',
    )
  return {
    config,
    state,
    settings,
    completed,
    busy,
    error,
    setError,
    success,
    setSuccess,
    report,
    revision,
    offline,
    reload,
    choose,
    chooseDaily,
    start,
    act,
    dismiss: () => {
      ++sequence.current
      track(null)
      setCompleted(null)
    },
  }
}
