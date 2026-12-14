import { useState, useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
  BookmarkIcon,
  CheckCircleIcon,
  DocumentDuplicateIcon,
  LightBulbIcon,
  PlayIcon,
} from '@heroicons/react/24/outline'
import type { Run, Problem, RunResult } from 'shared/types'
import type { Practice } from '../hooks/usePractice'
import { draftOutput, saveOutput } from '../utils/continuity'
import { display, stamp } from '../utils/time'

export const labels = { solved: '해결', partial: '부분 해결', failed: '미해결' }
const checks = { checked: '출력 검산 완료', manual: '직접 기록', 'solved.ac': 'solved.ac 공개 이력' }
export const where = (p: Problem) =>
  p.exercise
    ? (p.studyDay ? p.studyDay + ' 공통 · ' : '') + '연습 ' + String(-p.problemId).padStart(2, '0')
    : '백준 #' + p.problemId

function Block({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied('복사됨')
    } catch {
      setCopied('직접 선택해 주세요')
    }
  }
  return (
    <div className="code-block">
      <div className="row apart">
        <strong>{label}</strong>
        <button className="plain small" type="button" onClick={copy}>
          <DocumentDuplicateIcon />
          {copied || '복사'}
        </button>
      </div>
      <pre>{value}</pre>
    </div>
  )
}
function Statement({ problem }: { problem: Problem }) {
  const ex = problem.exercise
  if (!ex) return <p>백준에서 문제를 풀고 이곳에서 제출 기록을 조회하거나 결과를 직접 남기세요.</p>
  return (
    <>
      <p className="statement">{ex.statement}</p>
      <div className="limits">
        <b>입력 조건</b> {ex.constraints}
      </div>
      <div className="columns examples">
        <Block label="예제 입력" value={ex.sampleInput} />
        <Block label="예제 출력" value={ex.sampleOutput} />
      </div>
    </>
  )
}

type Draft = { base: string; notes: string }
function useNotes(run: Run) {
  const storageKey = 'solandi:note:' + run.id
  const [draft, setDraft] = useState<Draft | null>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null')
      return typeof saved?.base === 'string' && typeof saved?.notes === 'string' ? saved : null
    } catch {
      return null
    }
  })
  const [warning, setWarning] = useState('')
  function change(text: string) {
    const next = run.notes === text ? null : { notes: text, base: draft?.base ?? run.notes }
    setDraft(next)
    try {
      if (next) sessionStorage.setItem(storageKey, JSON.stringify(next))
      else sessionStorage.removeItem(storageKey)
    } catch {
      setWarning('이 창을 닫기 전에 메모를 저장해 주세요.')
    }
  }
  useEffect(() => {
    if (draft && run.notes === draft.notes) {
      setDraft(null)
      try {
        sessionStorage.removeItem(storageKey)
      } catch {
        /* isolated tab */
      }
    }
  }, [draft, run.notes, storageKey])
  const conflict = !!draft && run.notes !== draft.base && run.notes !== draft.notes
  return {
    notes: draft?.notes ?? run.notes,
    change,
    conflict,
    warning,
    storageKey,
    check: () => !conflict || confirm('다른 창에서 저장한 메모를 이 창의 내용으로 바꿀까요?'),
  }
}

function Worklog({ app, run }: { app: Practice; run: Run }) {
  const { busy, act, settings } = app
  const { notes, change, conflict, warning, storageKey, check } = useNotes(run)
  const [answer, setAnswer] = useState(() => (run.result ? '' : draftOutput(run.id)))
  const [restored, setRestored] = useState(!!answer)
  const [draftFailed, setDraftFailed] = useState(false)
  const editAnswer = (value: string) => {
    setAnswer(value)
    setRestored(false)
    setDraftFailed(!saveOutput(run.id, value))
  }
  const exercise = run.problem.exercise
  async function finish(result: RunResult | 'sync') {
    if (
      (result === 'partial' || result === 'failed') &&
      !confirm('현재 풀이를 ' + labels[result] + '로 마치고 복습 노트에 남길까요?')
    )
      return
    if (!check()) return
    const saved = await act(
      run,
      result === 'sync' ? { type: 'sync', notes } : { type: 'finish', result, notes, answer },
    )
    if (saved) {
      saveOutput(run.id, '')
      try {
        sessionStorage.removeItem(storageKey)
      } catch {
        /* memory only */
      }
      window.scrollTo(0, 0)
    }
  }
  function save(bookmark: boolean) {
    if (check()) void act(run, { type: 'save', notes, bookmark })
  }
  return (
    <>
      <div className="stack tight">
        <label>
          내 풀이 메모
          <textarea
            rows={3}
            value={notes}
            maxLength={2000}
            onChange={(e) => change(e.target.value)}
            placeholder="막힌 부분이나 시간 복잡도를 적어 보세요."
          />
        </label>
        {warning && <p className="small">{warning}</p>}
        {conflict && (
          <div className="inset">
            <b>다른 창에서 바꾼 메모</b>
            <p>{run.notes || '비어 있음'}</p>
            <button onClick={() => change(run.notes)}>서버 메모 사용</button>
          </div>
        )}
        <div className="row apart">
          <button disabled={busy} onClick={() => save(!run.bookmark)} aria-pressed={run.bookmark}>
            <BookmarkIcon />
            {run.bookmark ? '복습 표시 해제' : '복습 표시'}
          </button>
          <button disabled={busy || notes === run.notes} onClick={() => save(run.bookmark)}>
            메모 저장
          </button>
        </div>
      </div>
      {!run.result && (
        <div className="stack">
          <hr />
          {exercise ? (
            <form
              className="stack tight"
              onSubmit={(event) => {
                event.preventDefault()
                void finish('solved')
              }}
            >
              <h3>출력 검산</h3>
              <p>
                아래 입력의 출력값을 제출하세요. 코드는 실행하지 않습니다. 틀려도 다시 시도할 수 있어요.
              </p>
              <Block label="검산 입력" value={exercise.input} />
              <label>
                내 출력값
                <textarea
                  value={answer}
                  required
                  rows={2}
                  maxLength={1500}
                  onChange={(e) => editAnswer(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="공백과 줄바꿈은 동일하게 처리합니다."
                />
              </label>
              <div className="row apart wraprow">
                <small role="status">
                  {draftFailed
                    ? '임시 저장이 꺼져 있어요. 새로고침 전에 출력값을 복사하세요.'
                    : restored
                      ? '이 탭에 임시 저장한 출력값을 복구했습니다.'
                      : '입력한 출력값은 풀이를 마칠 때까지 이 탭에 임시 저장됩니다.'}
                </small>
                {answer && (
                  <button
                    type="button"
                    className="plain small"
                    disabled={busy}
                    onClick={() => {
                      if (confirm('입력한 출력값을 지울까요?')) editAnswer('')
                    }}
                  >
                    출력값 지우기
                  </button>
                )}
              </div>
              <button className="primary large" disabled={busy || !answer.trim()}>
                <CheckCircleIcon />
                검산하고 마치기
              </button>
            </form>
          ) : (
            <>
              {run.handle ? (
                <>
                  <p>
                    {run.handle}의 공개 이력을 확인해 해결 또는 부분 해결로 마칩니다. 이전 제출도 포함될 수
                    있습니다.
                  </p>
                  <button disabled={busy} onClick={() => finish('sync')}>
                    <ArrowPathIcon />
                    solved.ac에서 확인하고 마치기
                  </button>
                </>
              ) : (
                <p>
                  제출 이력 확인은 <Link to="/settings">설정</Link>에서 아이디를 지정한 뒤 시작한 문제부터
                  가능합니다. {settings.bojHandle && '현재 기록에는 직접 결과를 남기세요.'}
                </p>
              )}
              <button className="primary" disabled={busy} onClick={() => finish('solved')}>
                <CheckCircleIcon />
                직접 해결로 기록
              </button>
            </>
          )}
          <div className="row even">
            <button onClick={() => finish('partial')} disabled={busy}>
              부분 해결로 마치기
            </button>
            <button onClick={() => finish('failed')} disabled={busy}>
              미해결로 마치기
            </button>
          </div>
        </div>
      )}
    </>
  )
}
export function Review({ app, run }: { app: Practice; run: Run }) {
  const navigate = useNavigate()
  const p = run.problem
  async function retry() {
    if (await app.choose(p.exercise ? 'workbook' : 'manual', [p.problemId])) {
      navigate('/')
      window.scrollTo(0, 0)
    }
  }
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
      <Worklog app={app} run={run} />
      <div className="row wraprow">
        <button onClick={retry} disabled={app.busy || !!app.state?.active}>
          <ArrowPathIcon />
          다시 풀기
        </button>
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
