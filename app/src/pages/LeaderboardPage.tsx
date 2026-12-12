import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeftIcon, ChevronRightIcon, TrophyIcon } from '@heroicons/react/24/outline'
import type { Ranking } from 'shared/types'
import type { Practice } from '../hooks/usePractice'
import { day, display } from '../utils/time'
import { api } from '../utils/api'

export default function LeaderboardPage({ app }: { app: Practice }) {
  const [week, setWeek] = useState('')
  const [latest, setLatest] = useState('')
  const [data, setData] = useState<Ranking>()
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const { revision, report, config } = app
  useEffect(() => {
    let valid = true
    setFailed(false)
    api<Ranking>('leaderboard' + (week ? '?weekStart=' + week : ''))
      .then((board) => {
        if (!valid) return
        setData(board)
        if (!week) setLatest(board.weekStart)
      })
      .catch((e) => {
        if (valid) {
          report(e)
          setFailed(true)
        }
      })
    return () => {
      valid = false
    }
  }, [revision, report, week, retry])
  const start = data?.weekStart
  return (
    <>
      <div className="heading">
        <div>
          <span className="eyebrow">WEEKLY CHALLENGE</span>
          <h1>주간 순위</h1>
        </div>
        <button
          onClick={() => {
            setWeek('')
            setRetry((r) => r + 1)
          }}
        >
          이번 주
        </button>
      </div>
      <section className="card stack">
        {start && (
          <div className="row apart">
            <button
              aria-label="지난주"
              disabled={start < '2000-01-10'}
              onClick={() => setWeek(day(start, -7))}
            >
              <ChevronLeftIcon />
            </button>
            <h2 className="date-range">
              {start} ~ {day(start, 6)}
            </h2>
            <button aria-label="다음 주" disabled={latest <= start} onClick={() => setWeek(day(start, 7))}>
              <ChevronRightIcon />
            </button>
          </div>
        )}
        {failed ? (
          <button onClick={() => setRetry((n) => n + 1)}>다시 불러오기</button>
        ) : !data ? (
          <p role="status">순위를 가져오는 중입니다.</p>
        ) : !data.entries.length ? (
          <div className="empty">
            <TrophyIcon />
            <h3>아직 등록된 풀이가 없어요.</h3>
            <p>30분 연습에서 주간 순위 참여를 켜면 시간 안에 해결한 문제가 집계됩니다.</p>
            <Link to="/">첫 도전 시작하기</Link>
          </div>
        ) : (
          <div className="table-box">
            <table>
              <caption className="sr">{start}부터 한 주간의 연습 순위</caption>
              <thead>
                <tr>
                  {['순위', '별명', '해결', '평균 시간', '점수'].map((col) => (
                    <th key={col} scope="col">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.entries.map((r, i) => (
                  <tr key={i} className={r.mine ? 'mine' : ''}>
                    <td>{i + 1}</td>
                    <th scope="row">
                      {r.name}
                      {r.mine && ' (나)'}
                    </th>
                    <td>
                      {r.count} {r.manual > 0 && <small>직접 {r.manual}</small>}
                    </td>
                    <td>{display(r.average * 1000)}</td>
                    <td>
                      <strong>{r.points}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section className="card stack">
        <h2>집계 방식</h2>
        <ul>
          <li>
            {config.timezone} 기준 월요일부터 일요일까지, 브라우저 계정별로 같은 문제의 첫 공개 해결만
            합산합니다.
          </li>
          <li>시간을 멈추거나 조정한 연습과 시간 초과는 개인 기록에만 남습니다.</li>
          <li>해결 10점에 남은 분을 반올림해 최대 5점을 더합니다. 유형이나 힌트를 보면 총 2점을 뺍니다.</li>
          <li>
            상위 100명을 점수, 해결 수, 짧은 평균 시간 순으로 정렬합니다. 직접 기록과 공개 이력 조회가
            포함된 연습용 순위입니다.
          </li>
          <li>
            공개 기록은 <Link to="/history">복습 노트</Link>에서 내릴 수 있습니다.{' '}
            {config.weeklyReport &&
              '매주 상위 10명은 Discord 채널에도 게시됩니다. 이미 전송된 내용은 남습니다.'}
          </li>
        </ul>
      </section>
    </>
  )
}
