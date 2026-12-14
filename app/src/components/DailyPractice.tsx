import { Link } from 'react-router-dom'
import { CalendarDaysIcon } from '@heroicons/react/24/outline'
import type { Practice } from '../hooks/usePractice'

const status = { solved: '해결', partial: '부분', failed: '미해결', active: '진행' }
export default function DailyPractice({ app }: { app: Practice }) {
  const { daily, draw } = app.state!
  const today = daily.days.at(-1)?.result
  const picked = draw?.problem.studyDay === daily.day
  const solved = daily.days.filter((entry) => entry.result === 'solved').length
  const pick = async () => {
    if (picked) {
      document.getElementById('problem-title')?.focus()
      return
    }
    if (draw && !window.confirm('선택한 문제를 오늘의 공통 문제로 바꿀까요?')) return
    await app.chooseDaily()
  }
  return (
    <section className="daily" aria-labelledby="daily-label">
      <div className="row apart wraprow">
        <h3 id="daily-label">
          <CalendarDaysIcon />
          오늘의 공통 문제
        </h3>
        <small>
          {daily.day} · {app.config.timezone}
        </small>
      </div>
      <div className="daily-title row apart wraprow">
        <strong>{daily.title}</strong>
        {today ? (
          <Link to="/history?scope=daily">{status[today]} · 기록 보기</Link>
        ) : (
          <button disabled={app.busy} onClick={pick}>
            {picked ? '선택한 문제 보기' : '공통 문제 선택'}
          </button>
        )}
      </div>
      <p className="small">
        같은 서버에서 같은 입력으로 하루 한 번 도전해요. 시작 시각과 메모는 각자 관리합니다.
      </p>
      <ol aria-label="최근 7일 내 공통 문제 기록">
        {daily.days.map(({ day, result }) => (
          <li
            key={day}
            data-state={result || 'empty'}
            aria-current={day === daily.day ? 'date' : undefined}
          >
            <time dateTime={day}>
              {Number(day.slice(5, 7))}/{Number(day.slice(8))}
            </time>
            <b>{result ? status[result] : <span aria-label="기록 없음">–</span>}</b>
          </li>
        ))}
      </ol>
      <div className="row apart wraprow">
        <small>최근 7일 중 {solved}일 해결</small>
        <Link className="small" to="/history?scope=daily">
          공통 문제 복습
        </Link>
      </div>
    </section>
  )
}
