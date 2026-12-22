import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowPathIcon, BookmarkIcon, CheckCircleIcon } from '@heroicons/react/24/outline'
import type { Run, RunResult } from 'shared/types'
import type { Practice } from '../hooks/usePractice'
import { acknowledgeNote, draftOutput, saveOutput } from '../utils/continuity'
import { useNotes } from '../hooks/useNotes'
import { labels } from '../utils/problem'
import { Block } from './Exercise'

export function Worklog({ app, run }: { app: Practice; run: Run }) {
  const { busy, act, settings } = app
  const { notes, change, conflict, warning, check } = useNotes(run)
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
      acknowledgeNote(run.id, notes)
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
