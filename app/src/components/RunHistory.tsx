import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowDownTrayIcon,
  BookmarkIcon,
  ChevronDownIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline'
import type { Practice, History } from '../hooks/usePractice'
import { api } from '../utils/api'
import { stamp } from '../utils/time'
import { Review } from './Review'
import { PlanItem, PlanTabs, planScopes } from './ReviewPlan'
import { labels, where } from '../utils/problem'
const size = 12
const scopes = [
  ['all', '전체'],
  ['marked', '복습 표시'],
  ['review', '부분·미해결 기록'],
  ['solved', '해결'],
  ['shared', '순위 공개'],
  ['daily', '공통 문제'],
  ...planScopes,
]
export default function RunHistory({ app }: { app: Practice }) {
  const { revision, report, config } = app
  const [query, setQuery] = useState('')
  const [q, setQ] = useState('')
  const [params, setParams] = useSearchParams()
  const requested = params.get('scope')
  const scope = scopes.find(([key]) => key === requested)?.[0] ?? 'all'
  const planning = planScopes.some(([key]) => key === scope)
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState('')
  const request = new URLSearchParams({
    q,
    scope,
    limit: String(size),
    offset: String(page * size),
  }).toString()
  const [response, setData] = useState<{ request: string; result: History }>()
  const data = response?.request === request ? response.result : undefined
  const [retry, setRetry] = useState(0)
  const [error, setError] = useState(false)
  useEffect(() => {
    let ok = true
    setError(false)
    api<History>('runs?' + request)
      .then((result) => {
        if (!ok) return
        if (!result.runs.length && page > 0) {
          setPage(0)
          return
        }
        setData({ request, result })
      })
      .catch((e) => {
        if (ok) {
          report(e)
          setError(true)
        }
      })
    return () => {
      ok = false
    }
  }, [request, page, report, revision, retry])
  function selectScope(next: string) {
    if (next === scope) return
    if (planning !== planScopes.some(([key]) => key === next)) {
      setQuery('')
      setQ('')
    }
    setParams(next === 'all' ? {} : { scope: next }, { replace: true })
    setData(undefined)
    setOpen('')
    setPage(0)
  }
  function go(nextPage: number) {
    setOpen('')
    setPage(nextPage)
    setData(undefined)
    window.scrollTo(0, 0)
  }
  return (
    <>
      <div className="heading">
        <div>
          <span className="eyebrow">REVIEW</span>
          <h1>복습 노트</h1>
        </div>
        <a href="/api/runs/export" className="button" download>
          <ArrowDownTrayIcon />
          전체 기록 JSON
        </a>
      </div>
      <section className="card stack">
        <div className="row apart wraprow">
          <h2>{planning ? '내 복습 일정' : `완료한 풀이 ${app.state!.stats.total}건`}</h2>
          {planning ? (
            <button onClick={() => selectScope('all')}>전체 풀이로</button>
          ) : (
            <p>{config.timezone} 기준 · 내 기록만 표시</p>
          )}
        </div>
        <PlanTabs plan={data?.plan} scope={scope} onSelect={selectScope} />
        <form
          className={planning ? 'search for-plan' : 'search'}
          onSubmit={(e) => {
            e.preventDefault()
            setOpen('')
            setData(undefined)
            setQ(query.trim())
            setPage(0)
            setRetry((r) => r + 1)
          }}
        >
          {!planning && (
            <select aria-label="기록 구분" value={scope} onChange={(e) => selectScope(e.target.value)}>
              {scopes.map(([s, t]) => (
                <option value={s} key={s}>
                  {t}
                </option>
              ))}
            </select>
          )}
          <input
            type="search"
            aria-label="기록 검색"
            placeholder={planning ? '최근 풀이 검색' : '제목, 문제 번호, 메모'}
            maxLength={80}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button>
            <MagnifyingGlassIcon />
            검색
          </button>
        </form>
        {error ? (
          <button onClick={() => setRetry((n) => n + 1)}>다시 불러오기</button>
        ) : !data ? (
          <p role="status">기록을 가져오는 중입니다.</p>
        ) : !data.filtered ? (
          <div className="empty">
            <BookmarkIcon />
            <h3>
              {!q && scope === 'due' && data.stats.total > 0
                ? '오늘 복습할 문제를 모두 마쳤어요.'
                : data.stats.total
                  ? '조건에 맞는 기록이 없어요.'
                  : '첫 풀이를 기다리고 있어요.'}
            </h3>
            <p>
              {!q && scope === 'due' && data.stats.total > 0
                ? '다음 일정에서 예정일을 보거나 새 문제를 풀어 보세요.'
                : data.stats.total
                  ? '다른 검색어나 기록 구분을 선택해 주세요.'
                  : '연습을 마치면 여기에서 메모와 결과를 볼 수 있어요.'}
            </p>
            <Link to="/">연습하러 가기</Link>
          </div>
        ) : (
          <>
            <p>
              {q && '“' + q + '” · '}
              {data.plan && `${data.plan.today} · ${config.timezone} · `}
              {data.filtered}
              {data.plan ? '문제' : '건'}
            </p>
            <div className="records">
              {data.runs.map((run, index) => (
                <div className="record" key={run.id}>
                  <button
                    className="item"
                    aria-expanded={open === run.id}
                    onClick={() => setOpen(open === run.id ? '' : run.id)}
                  >
                    <span className="record-title">
                      <small>
                        {where(run.problem)} · {stamp(run.endedAt!, config.timezone)}
                      </small>
                      <strong>
                        {run.bookmark && <BookmarkIcon />}
                        {run.problem.titleKo}
                      </strong>
                      {run.notes && (!data.plan || open === run.id) && (
                        <small className="snippet">{run.notes}</small>
                      )}
                    </span>
                    <span className={'tag ' + run.result}>{labels[run.result!]}</span>
                    <b>+{run.points}점</b>
                    <ChevronDownIcon />
                  </button>
                  {data.plan && (
                    <PlanItem
                      step={data.plan.items[index]}
                      today={data.plan.today}
                      app={app}
                      run={run}
                      expanded={open === run.id}
                    />
                  )}
                  {open === run.id && (
                    <div className="panel">
                      <Review app={app} run={run} />
                    </div>
                  )}
                </div>
              ))}
            </div>
            {data.filtered > size && (
              <div className="row apart">
                <button onClick={() => go(page - 1)} disabled={!page}>
                  이전
                </button>
                <span>
                  {page + 1} / {Math.ceil(data.filtered / size)}
                </span>
                <button onClick={() => go(page + 1)} disabled={(page + 1) * size >= data.filtered}>
                  다음
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </>
  )
}
