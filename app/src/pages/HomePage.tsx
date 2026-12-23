import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowPathRoundedSquareIcon,
  ArrowRightIcon,
  BookOpenIcon,
  GlobeAltIcon,
  HashtagIcon,
} from '@heroicons/react/24/outline'
import type { Source } from 'shared/types'
import type { Practice } from '../hooks/usePractice'
import { parseIds } from '../utils/preferences'
import DailyPractice from '../components/DailyPractice'
import TimerPanel from '../components/TimerPanel'
import ProblemCard from '../components/ProblemCard'
import { Review } from '../components/Review'
const choices = [
  ['workbook', '연습장', BookOpenIcon],
  ['solved.ac', '실버 랜덤', GlobeAltIcon],
  ['manual', '백준 번호', HashtagIcon],
] as const
function Picker({ app }: { app: Practice }) {
  const { busy, state, settings, choose, report } = app
  const [source, setSource] = useState<Source>(state?.draw?.problem.source || 'workbook')
  const [numbers, setNumbers] = useState('')
  const [id, setId] = useState('0')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const ids =
        source === 'workbook' && id !== '0' ? [Number(id)] : source === 'manual' ? parseIds(numbers) : []
      if (await choose(source, ids)) document.getElementById('problem-title')?.focus()
    } catch (err) {
      report(err)
    }
  }
  const book = state?.book || []
  const online = source === 'solved.ac'
  return (
    <div className="card picker stack">
      <div className="row apart">
        <h2>문제 선택</h2>
        <small>
          {online ? 'solved.ac' : source === 'workbook' ? book.length + '가지 유형별 연습' : 'acmicpc.net'}
        </small>
      </div>
      <div className="sources row" role="group" aria-label="문제 출처">
        {choices.map(([value, label, Icon]) => (
          <button key={value} aria-pressed={source === value} onClick={() => setSource(value)}>
            <Icon />
            {label}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="stack tight">
        {source === 'workbook' ? (
          <>
            <p>예제로 풀이를 연습하고, 매번 바뀌는 검산 입력에 맞춰 출력값을 확인하세요.</p>
            <label className="sr" htmlFor="book">
              연습장 문제
            </label>
            <select id="book" value={id} onChange={(e) => setId(e.target.value)}>
              <option value="0">전체 문제에서 무작위 선택</option>
              {book.map((b, i) => (
                <option key={b.problemId} value={b.problemId}>
                  {String(i + 1).padStart(2, '0')} · {b.titleKo}
                  {!settings.hideTier ? ' (' + b.tier + ')' : ''}
                </option>
              ))}
            </select>
          </>
        ) : online ? (
          <div className="inset stack tight">
            <p>
              실버 V부터 I까지 검색해 백준 문제로 연결합니다. 검색이 안 되면 번호로 직접 고를 수 있어요.
            </p>
            <span className="small">
              {settings.language === 'ko' ? '한국어' : '전체 언어'} ·{' '}
              {settings.bojHandle || '아이디 미지정'} · 포함 {settings.includeTags.join(', ') || '전체'} ·
              제외 {settings.excludeTags.join(', ') || '없음'}
            </span>
            <Link to="/settings">
              아이디와 검색 조건 변경 <ArrowRightIcon />
            </Link>
          </div>
        ) : (
          <>
            <label>
              문제 번호
              <input
                required
                value={numbers}
                onChange={(e) => setNumbers(e.target.value)}
                maxLength={850}
                placeholder="예) 1000, 1012, 1920"
              />
            </label>
            <p>번호가 여러 개면 하나를 뽑습니다. 존재 여부와 난이도는 백준에서 확인하세요.</p>
          </>
        )}
        <button disabled={busy} className={state?.draw ? '' : 'primary large'}>
          {source === 'workbook' && id !== '0' ? (
            <>
              <ArrowRightIcon />이 문제로 연습
            </>
          ) : (
            <>
              <ArrowPathRoundedSquareIcon />
              {state?.draw ? '새 문제 뽑기' : '문제 뽑기'}
            </>
          )}
        </button>
      </form>
      {source === 'workbook' && <DailyPractice app={app} />}
    </div>
  )
}
export default function HomePage({ app, ms }: { app: Practice; ms: number }) {
  const { completed, state, dismiss } = app
  const { stats, active, draw } = state!
  const problem = active?.problem || draw?.problem
  return (
    <>
      <div className="heading">
        <div>
          <span className="eyebrow">ALGORITHM PRACTICE</span>
          <h1>{active ? '문제 풀이' : completed ? '오늘의 풀이' : '알고리즘 연습장'}</h1>
        </div>
        <div className="summary">
          <span>
            해결{' '}
            <b>
              {stats.solved}
              <small> / {stats.total}</small>
            </b>
          </span>
          <span>
            누적 점수 <b>{stats.points}</b>
          </span>
          <Link to="/history?scope=marked">
            복습 표시 <b>{stats.marked}</b> <ArrowRightIcon />
          </Link>
        </div>
      </div>
      <div className="layout">
        <div className="stack main-col">
          {completed && (
            <div className="card stack">
              <Review key={completed.id} run={completed} app={app} />
              <Link to="/history?scope=due">
                내 복습 일정 보기 <ArrowRightIcon />
              </Link>
              <button className="primary" onClick={dismiss}>
                다음 연습 준비 <ArrowRightIcon />
              </button>
            </div>
          )}
          {!active && !completed && <Picker app={app} />}
          {problem && <ProblemCard key={active?.id || draw?.token} app={app} ms={ms} />}
          {!active && !draw && !completed && (
            <section className="guide">
              <BookOpenIcon />
              <div>
                <h2>오답을 다음 문제로</h2>
                <p>
                  풀이 중 막힌 부분을 메모하고 복습 표시를 남기세요. 복습 노트에서 같은 문제를 새 입력으로
                  다시 풀 수 있어요.
                </p>
                <Link to="/history">
                  복습 노트 보기 <ArrowRightIcon />
                </Link>
              </div>
            </section>
          )}
        </div>
        <aside>
          <TimerPanel app={app} ms={ms} />
        </aside>
      </div>
    </>
  )
}
