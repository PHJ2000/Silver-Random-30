import { useState, useEffect, type FormEvent } from 'react'
import { NavLink, Route, Routes, useLocation, Navigate, Link } from 'react-router-dom'
import {
  ClockIcon,
  BookOpenIcon,
  TrophyIcon,
  Cog6ToothIcon,
  XMarkIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline'
import type { Session } from 'shared/types'
import { api, session, message } from './utils/api'
import { usePrefs } from './store/settings'
import { useSettingsFileSync } from './hooks/useSettingsFileSync'
import { usePractice } from './hooks/usePractice'
import { useClock } from './hooks/useClock'
import { display } from './utils/time'
import HomePage from './pages/HomePage'
import TimerPanel from './components/TimerPanel'
import RunHistory from './components/RunHistory'
import SettingsPanel from './components/SettingsPanel'
import LeaderboardPage from './pages/LeaderboardPage'

const nav = [
  ['/', '연습', ClockIcon],
  ['/history', '복습 노트', BookOpenIcon],
  ['/leaderboard', '주간 순위', TrophyIcon],
  ['/settings', '설정', Cog6ToothIcon],
] as const
function Brand() {
  return (
    <Link to="/" className="brand">
      <img aria-hidden src="/favicon.svg" width="34" height="34" alt="" />
      실랜디 <span>30</span>
    </Link>
  )
}

export default function App() {
  const [config, setConfig] = useState<Session>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const {
    settings: { theme },
  } = usePrefs()
  useSettingsFileSync()
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    session()
      .then(setConfig)
      .catch((e) => setError(message(e)))
  }, [])
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    const form = new FormData(event.currentTarget)
    try {
      setConfig(
        await api<Session>('session', { key: form.get('key'), restore: form.get('restore') || undefined }),
      )
    } catch (e) {
      setError(message(e))
    } finally {
      setPending(false)
    }
  }
  if (config?.authorized) return <Workspace config={config} />
  return (
    <main className="gate">
      <Brand />
      <div className="card stack">
        <h1>{config ? '스터디에 입장하기' : '연습장 연결'}</h1>
        {error && (
          <p role="alert" className="issue">
            {error}
          </p>
        )}
        {!config ? (
          error ? (
            <button onClick={() => location.reload()}>다시 연결</button>
          ) : (
            <p role="status">풀이를 불러오고 있습니다.</p>
          )
        ) : (
          <form className="stack" onSubmit={login}>
            <label>
              스터디 키
              <input name="key" type="password" required maxLength={512} autoComplete="current-password" />
            </label>
            <label>
              개인 복구 코드 (선택)
              <input name="restore" type="password" maxLength={43} minLength={43} autoComplete="off" />
            </label>
            <p>새로 참여하면 설정에서 복구 코드를 발급해 보관하세요. 기록은 브라우저 쿠키에 연결됩니다.</p>
            <button className="primary" disabled={pending}>
              입장하기
            </button>
          </form>
        )}
      </div>
    </main>
  )
}

function Workspace({ config }: { config: Session }) {
  const app = usePractice(config)
  const ms = useClock(app)
  const { state, error, setError, offline, success, setSuccess, reload } = app
  const { pathname } = useLocation()
  const mini = pathname === '/mini'
  const prefError = usePrefs((s) => s.error)
  useEffect(() => {
    window.scrollTo(0, 0)
    setError('')
  }, [pathname, setError])
  const sync = () => {
    setError('')
    void reload(true)
  }
  const status = (
    <div className="feedback">
      {(error || prefError) && (
        <div role="alert" className="issue">
          <span>{error || prefError}</span>
          {offline && <button onClick={sync}>동기화</button>}
          {error && (
            <button aria-label="안내 닫기" onClick={() => setError('')}>
              <XMarkIcon />
            </button>
          )}
        </div>
      )}
      {success && (
        <div className="success" role="status">
          <span>{success}</span>
          <button className="plain" aria-label="알림 닫기" onClick={() => setSuccess('')}>
            <XMarkIcon />
          </button>
        </div>
      )}
    </div>
  )
  if (!state)
    return (
      <main className="gate">
        <Brand />
        {status}
        {error ? (
          <button onClick={() => location.reload()}>페이지 새로고침</button>
        ) : (
          <p role="status">서버에서 연습장을 가져오고 있습니다.</p>
        )}
      </main>
    )
  if (mini)
    return (
      <main className="mini">
        {status}
        <TimerPanel app={app} ms={ms} mini />
      </main>
    )
  return (
    <>
      <a className="skip" href="#content">
        본문으로 건너뛰기
      </a>
      <header className={state.active ? 'has-clock' : ''}>
        <div className="bar wrap">
          <Brand />
          <nav aria-label="주요 메뉴">
            {nav.map(([to, name, Icon]) => (
              <NavLink key={to} to={to} end>
                <Icon />
                {name}
              </NavLink>
            ))}
          </nav>
          <div className="presence">
            {state.active ? (
              <a
                href={pathname === '/' ? '#timer' : '/'}
                className="live"
                aria-label={'타이머로 이동, 남은 시간 ' + display(ms)}
              >
                <span className="dot" />
                {display(ms)}
              </a>
            ) : (
              <span>{app.settings.name}</span>
            )}
            <button aria-label="서버와 동기화" title="서버와 동기화" disabled={app.busy} onClick={sync}>
              <ArrowPathIcon />
            </button>
          </div>
        </div>
      </header>
      {status}
      <main id="content" className="wrap">
        <Routes>
          <Route path="/" element={<HomePage app={app} ms={ms} />} />
          <Route path="/history" element={<RunHistory app={app} />} />
          <Route path="/leaderboard" element={<LeaderboardPage app={app} />} />
          <Route path="/settings" element={<SettingsPanel app={app} />} />
          <Route path="*" element={<Navigate replace to="/" />} />
        </Routes>
      </main>
    </>
  )
}
