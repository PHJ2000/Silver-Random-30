import { useState } from 'react'
import type { Drill, DrillResult } from 'shared/types'
import { api, message } from '../utils/api'
import { Block } from './Exercise'

type Attempt = Drill & { text: string; result?: DrillResult }

function feedback(result: DrillResult) {
  if (result.status === 'different') {
    const hint = {
      missing: '값부터 빠졌습니다.',
      extra: '값부터는 필요하지 않습니다.',
      value: '값이 다릅니다.',
    }
    return (
      <p className="drill-miss">
        출력의 {result.position}번째 {hint[result.kind]} 공백과 줄바꿈은 구분하지 않습니다.
      </p>
    )
  }
  return (
    <div className="drill-solution">
      <b>{result.status === 'shown' ? '해설을 열었습니다.' : '출력이 일치합니다.'}</b>
      <pre>{result.expected}</pre>
      <p>{result.why}</p>
    </div>
  )
}

export function Drills({ id }: { id: string }) {
  const endpoint = 'runs/' + id + '/drills'
  const [attempts, setAttempts] = useState<Attempt[]>([])
  const [index, setIndex] = useState(0)
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState('')
  const item = attempts[index]
  const done = (row: Attempt) => row.result?.status === 'correct' || row.result?.status === 'shown'
  const completed = attempts.filter(done).length

  function edit(next: Attempt) {
    setAttempts((rows) => rows.map((row, i) => (i === index ? next : row)))
    setError('')
  }

  async function request(mode: 'load' | 'check' | 'show') {
    if (waiting) return
    setWaiting(true)
    setError('')
    try {
      if (mode === 'load') {
        const examples = await api<Drill[]>(endpoint)
        setAttempts(examples.map((row) => ({ ...row, text: '' })))
      } else {
        const result = await api<DrillResult>(
          endpoint,
          mode === 'check' ? { index, answer: item.text } : { index, reveal: true },
        )
        edit({ ...item, result })
      }
    } catch (e) {
      setError(message(e))
    } finally {
      setWaiting(false)
    }
  }

  return (
    <details
      className="drills"
      onToggle={(event) => {
        if (event.currentTarget.open && !attempts.length) void request('load')
      }}
    >
      <summary>경계값 연습{item && ` · ${completed}/${attempts.length} 확인`}</summary>
      <div className="stack tight" aria-busy={waiting}>
        <p>
          같은 문제에 다른 입력을 넣어 보세요. 점수와 복습 일정은 그대로입니다. 이 화면을 벗어나면 연습
          내용이 사라집니다.
        </p>
        {!!error && (
          <div role="alert">
            <p>{error}</p>
            {!item && (
              <button disabled={waiting} onClick={() => request('load')}>
                연습 다시 불러오기
              </button>
            )}
          </div>
        )}
        {waiting && <small role="status">확인 중…</small>}
        {item && (
          <>
            <div className="row wraprow" role="group" aria-label="연습할 입력">
              {attempts.map((row, i) => (
                <button
                  key={row.input}
                  className="small"
                  aria-pressed={index === i}
                  disabled={waiting}
                  onClick={() => {
                    setIndex(i)
                    setError('')
                  }}
                >
                  {i + 1}. {row.title}
                  {done(row) ? (row.result?.status === 'correct' ? ' · 일치' : ' · 해설') : ''}
                </button>
              ))}
            </div>
            <Block label={item.title} value={item.input} />
            <form
              className="stack tight"
              onSubmit={(e) => {
                e.preventDefault()
                if (item.text.trim() && !done(item)) void request('check')
              }}
            >
              <label>
                연습 출력값
                <textarea
                  rows={2}
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={1500}
                  required
                  value={item.text}
                  readOnly={waiting || done(item)}
                  onChange={(e) => edit({ ...item, text: e.target.value, result: undefined })}
                />
              </label>
              {!done(item) && (
                <div className="row wraprow">
                  <button className="primary" disabled={waiting || !item.text.trim()}>
                    연습 검산
                  </button>
                  <button type="button" disabled={waiting} onClick={() => request('show')}>
                    정답과 해설 보기
                  </button>
                </div>
              )}
            </form>
            <div role="status">{item.result && feedback(item.result)}</div>
            {done(item) && (
              <div className="row wraprow">
                {completed < attempts.length && (
                  <button onClick={() => setIndex(attempts.findIndex((row) => !done(row)))}>
                    남은 입력 풀기
                  </button>
                )}
                <button
                  className="plain small"
                  onClick={() => edit({ ...item, text: '', result: undefined })}
                >
                  이 입력 다시 연습
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </details>
  )
}
