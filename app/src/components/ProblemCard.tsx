import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { ArrowTopRightOnSquareIcon, LightBulbIcon, PlayIcon } from '@heroicons/react/24/outline'
import type { Practice } from '../hooks/usePractice'
import { where } from '../utils/problem'
import { Statement } from './Exercise'
import { Worklog } from './Worklog'

export default function ProblemCard({ app, ms }: { app: Practice; ms: number }) {
  const { state, busy, act, settings } = app
  const { draw, active: run } = state!
  const problem = (run?.problem || draw?.problem)!
  const heading = useRef<HTMLHeadingElement>(null)
  const { exercise: ex } = problem
  const hasTags = problem.tags.length > 0
  const tags = run?.reveals.includes('tags')
  const reveal =
    run && hasTags && !tags && settings.autoReveal && run.durationSec * 1000 - ms >= 900000 && ms > 0
  const tried = useRef(false)
  useEffect(() => {
    if (reveal && !busy && !tried.current) {
      tried.current = true
      void act(run!, { type: 'reveal', part: 'tags' })
    }
  }, [reveal, run, act, busy])
  useEffect(() => {
    heading.current?.focus()
  }, [])
  return (
    <article className="card stack problem">
      <div className="row apart wraprow">
        <span className="tag">{where(problem)}</span>
        {draw && !problem.studyDay && (
          <span className="small">
            {draw.repeated ? '최근 뽑은 문제입니다.' : draw.totalCount + '개 중 선택'}
          </span>
        )}
        {run && (
          <span className="small">
            {run.name} · {run.sharing ? '주간 도전' : '개인 연습'}
          </span>
        )}
      </div>
      <h2 id="problem-title" tabIndex={-1} ref={heading}>
        {problem.titleKo}
      </h2>
      <div className="row wraprow">
        {problem.tier &&
          (!settings.hideTier || run?.reveals.includes('tier') ? (
            <span className="tag">{problem.tier}</span>
          ) : (
            run && (
              <button disabled={busy} onClick={() => act(run, { type: 'reveal', part: 'tier' })}>
                난이도 보기
              </button>
            )
          ))}
        {hasTags &&
          (tags
            ? problem.tags.map((t, i) => (
                <span className="tag" key={t + i}>
                  {t}
                </span>
              ))
            : run && (
                <button disabled={busy} onClick={() => act(run, { type: 'reveal', part: 'tags' })}>
                  유형 보기
                </button>
              ))}
        {ex && run && !run.reveals.includes('hint') && (
          <button disabled={busy} onClick={() => act(run, { type: 'reveal', part: 'hint' })}>
            <LightBulbIcon />
            힌트 보기
          </button>
        )}
      </div>
      {ex && run?.reveals.includes('hint') && (
        <div className="hint">
          <LightBulbIcon />
          {ex.hint}
        </div>
      )}
      {run && hasTags && (
        <p className="small">
          {tags || run.reveals.includes('hint')
            ? '유형·힌트를 열어 해결 점수에서 2점을 뺍니다.'
            : '유형 또는 힌트를 열면 총 2점이 차감됩니다.'}{' '}
          {!tags && settings.autoReveal && '15분 뒤에는 유형이 자동 공개됩니다.'}
        </p>
      )}
      <Statement problem={problem} />
      {problem.bojUrl && (
        <a
          className="button"
          target="_blank"
          href={problem.bojUrl}
          rel="noopener noreferrer"
          onClick={() => {
            if (!run && settings.autoStartOnOpen && !busy) void app.start()
          }}
        >
          백준 열기{!run && settings.autoStartOnOpen ? '와 동시에 시작' : ''}
          <ArrowTopRightOnSquareIcon />
        </a>
      )}
      {run ? (
        <Worklog run={run} app={app} />
      ) : (
        <>
          {hasTags && (!settings.hideTags || settings.autoReveal) && (
            <p className="small">
              {settings.hideTags ? '15분 뒤' : '시작할 때'} 유형을 공개하고 해결 점수에서 2점을 뺍니다.{' '}
              <Link to="/settings">변경</Link>
            </p>
          )}
          {problem.studyDay && problem.studyDay !== state!.daily.day && (
            <p role="status">선택한 공통 문제의 날짜가 지났습니다. 위에서 오늘의 문제를 선택하세요.</p>
          )}
          <button
            disabled={busy || (!!problem.studyDay && problem.studyDay !== state!.daily.day)}
            className="primary start-inline"
            onClick={app.start}
          >
            <PlayIcon />
            {settings.defaultDurationMin}분 시작
          </button>
        </>
      )}
    </article>
  )
}
