import { useState, useEffect, useCallback, useRef } from 'react'
import type { Draw, Problem, Run, Session, Source, RunResult, Reveal } from 'shared/types'
import { api, ApiError, message } from '../utils/api'
import { usePrefs, remember } from '../store/settings'
import { wakeAudio } from '../utils/alarm'

type Stats = { total: number; solved: number; points: number; marked: number }
type Action =
  | { type: 'pause' | 'resume' | 'reset' | 'unshare' }
  | { type: 'extend'; minutes: number }
  | { type: 'reveal'; part: Reveal }
  | { type: 'save'; notes: string; bookmark: boolean }
  | { type: 'sync'; notes: string }
  | { type: 'finish'; result: RunResult; notes: string; answer?: string }
export type History = { runs: Run[]; stats: Stats; filtered: number }
type Book = Pick<Problem, 'titleKo' | 'problemId' | 'tier'>[]
type Snapshot = { active: Run | null; draw: Draw | null; stats: Stats; book: Book; skew: number }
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
    locked = useRef(false)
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
  const reload = useCallback(
    async (clear = false) => {
      const id = ++sequence.current
      const before = Date.now()
      try {
        const [current, { draw }, { stats }, { items }] = await Promise.all([
          api<{ run: Run | null; serverTime: number }>('runs/active'),
          api<{ draw: Draw | null }>('problems/current'),
          api<History>('runs?limit=1'),
          api<{ items: Book }>('problems/book'),
        ])
        if (id !== sequence.current) return
        setState({
          active: current.run,
          draw: current.run ? null : draw,
          stats,
          book: items,
          skew: current.serverTime - (before + Date.now()) / 2,
        })
        if (current.run || draw || clear) setCompleted(null)
        setRevision((r) => r + 1)
        setOffline(false)
      } catch (e) {
        if (id !== sequence.current) return
        setOffline(true)
        report(e)
      }
    },
    [report],
  )
  useEffect(() => {
    const refresh = () => {
      if (!locked.current && document.visibilityState === 'visible') void reload()
    }
    const other = (event: StorageEvent) => {
      if (event.key !== signal) return
      if (event.newValue?.startsWith('session:')) {
        location.reload()
        return
      }
      if (!locked.current) void reload(true)
    }
    void reload()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('storage', other)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('storage', other)
    }
  }, [reload])
  useEffect(() => {
    if (!success) return
    const timer = setTimeout(() => setSuccess(''), 3500)
    return () => clearTimeout(timer)
  }, [success])
  const perform = async (work: () => Promise<void>, feedback = '') => {
    if (locked.current) return false
    locked.current = true
    ++sequence.current
    setError('')
    setBusy(true)
    setSuccess('')
    try {
      await work()
      setOffline(false)
      publish()
      setSuccess(feedback)
      return true
    } catch (e) {
      report(e)
      if (e instanceof ApiError) {
        if (e.status === 409 || e.status === 404) await reload(true)
        if (e.status === 0 || (e.status >= 500 && e.status !== 503)) setOffline(true)
      }
      return false
    } finally {
      setBusy(false)
      locked.current = false
    }
  }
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
      setState((s) => s && { ...s, active: null, draw })
      remember(draw.problem.problemId)
      setCompleted(null)
    })
  const apply = ({ run, serverTime }: Change) => {
    setState(
      (s) => s && { ...s, active: run.result ? null : run, draw: null, skew: serverTime - Date.now() },
    )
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
    start,
    act,
    dismiss: () => setCompleted(null),
  }
}
