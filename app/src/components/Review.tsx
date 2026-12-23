import { Link, useNavigate } from 'react-router-dom'
import { ArrowPathIcon, ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline'
import type { Run } from 'shared/types'
import type { Practice } from '../hooks/usePractice'
import { display, stamp } from '../utils/time'
import { labels, checks, where } from '../utils/problem'
import { Block, Statement } from './Exercise'
import { Worklog } from './Worklog'
import { Drills } from './Drills'
import { AttemptTimeline } from './AttemptTimeline'

export function RetryButton({ app, run }: { app: Practice; run: Run }) {
  const navigate = useNavigate()
  const p = run.problem
  async function retry() {
    if (app.state?.draw && !window.confirm('선택한 문제를 복습할 문제로 바꿀까요?')) return
    if (await app.choose(p.exercise ? 'workbook' : 'manual', [p.problemId])) {
      navigate('/')
      window.scrollTo(0, 0)
    }
  }
  return (
    <button onClick={retry} disabled={app.busy || !!app.state?.active}>
      <ArrowPathIcon />
      다시 풀기
    </button>
  )
}

export function Review({ app, run }: { app: Practice; run: Run }) {
  const p = run.problem
  return (
    <div className="stack">
      <div className="row apart wraprow">
        <span className="tag">
          {labels[run.result!]} · {checks[run.verdict!]}
        </span>
        <b>+{run.points}점</b>
      </div>
      <div>
        <h2>{p.titleKo}</h2>
        <p>
          {stamp(run.endedAt!, app.config.timezone)} · {display(run.durationSec * 1000 - run.remaining)}{' '}
          사용 · {where(p)}
        </p>
      </div>
      {p.bojUrl ? (
        <a href={p.bojUrl} target="_blank" rel="noopener noreferrer">
          백준 문제 열기 <ArrowTopRightOnSquareIcon />
        </a>
      ) : (
        <details>
          <summary>문제와 검산 입력 다시 보기</summary>
          <div className="stack">
            <Statement problem={p} />
            <Block label="검산 입력" value={p.exercise!.input} />
          </div>
        </details>
      )}
      {run.answer && (
        <div className="stack tight inset">
          <div className="row wraprow">
            {[p.tier, ...p.tags].map((tag) => (
              <span className="tag" key={tag}>
                {tag}
              </span>
            ))}
          </div>
          <b>기대 출력</b>
          <pre>{run.answer}</pre>
          <b>풀이 접근법</b>
          <p className="statement">{run.explanation}</p>
        </div>
      )}
      <AttemptTimeline key={run.id} id={run.id} version={run.version} timezone={app.config.timezone} />
      {p.exercise && <Drills key={run.id} id={run.id} />}
      <Worklog app={app} run={run} />
      <div className="row wraprow">
        <RetryButton app={app} run={run} />
        {run.sharing && (
          <button disabled={app.busy} onClick={() => app.act(run, { type: 'unshare' })}>
            순위에서 내리기
          </button>
        )}
        {app.state?.active && <Link to="/">진행 중인 문제로</Link>}
      </div>
    </div>
  )
}
