import { useEffect, useState } from 'react'
import type { AttemptHistory } from 'shared/types'
import { api, message } from '../utils/api'
import { checks, labels } from '../utils/problem'
import { display, stamp, timeChange } from '../utils/time'

type Props = { id: string; version: number; timezone: string }
function Timeline({ id, version, timezone }: Props) {
  const [data, setData] = useState<AttemptHistory>()
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let current = true
    setError('')
    api<AttemptHistory>('runs/' + id + '/attempts?page=' + page)
      .then((result) => {
        if (current) setData(result)
      })
      .catch((e) => {
        if (current) setError(message(e))
      })
    return () => {
      current = false
    }
  }, [id, version, page, retry])
  if (error)
    return (
      <div className="row wraprow">
        <span role="alert">{error}</span>
        <button onClick={() => setRetry((n) => n + 1)}>풀이 변화 다시 읽기</button>
      </div>
    )
  if (!data) return <p role="status">풀이를 불러오는 중입니다.</p>
  const busy = data.page !== page
  const [selected, previous] = data.items
  const compareTime =
    previous &&
    previous.result === 'solved' &&
    selected.result === 'solved' &&
    previous.verdict === selected.verdict &&
    previous.hint === selected.hint
  return (
    <div className="stack tight attempts" aria-busy={busy}>
      <div className="row wraprow">
        <b>이 기록까지 {data.total}회</b>
        <span>해결 {data.solved}회</span>
        <span>힌트 없이 해결 {data.withoutHint}회</span>
      </div>
      {data.page === 1 && previous && (
        <p className="inset">
          직전 {labels[previous.result]} → 이번 {labels[selected.result]}
          {compareTime && ' · 타이머 ' + timeChange(previous.usedMs, selected.usedMs)}
          {previous.hint !== selected.hint &&
            (selected.hint ? ' · 이번엔 힌트 사용' : ' · 이번엔 힌트 미사용')}
        </p>
      )}
      {data.total === 1 && <p>이 문제의 첫 기록입니다. 다시 풀고 마치면 두 기록을 비교할 수 있어요.</p>}
      <ol aria-label="최근 풀이부터" reversed start={data.items[0].number}>
        {data.items.map((item) => (
          <li key={item.number}>
            <div>
              <b>
                {item.number}회차{item.number === data.total ? ' · 선택한 기록' : ''}
              </b>
              <span>{stamp(item.endedAt, timezone)}</span>
            </div>
            <div>
              <b>
                {labels[item.result]} · {display(item.usedMs)}
              </b>
              <span>
                {checks[item.verdict]}
                {item.hint ? ' · 힌트 사용' : ''}
                {item.bookmark ? ' · 복습 표시' : ''}
              </span>
            </div>
          </li>
        ))}
      </ol>
      {data.pages > 1 && (
        <div className="row wraprow apart">
          <button disabled={busy || page === 1} onClick={() => setPage((n) => n - 1)}>
            더 최근 풀이
          </button>
          <span role="status">{busy ? '읽는 중' : data.page + ' / ' + data.pages}</span>
          <button disabled={busy || page === data.pages} onClick={() => setPage((n) => n + 1)}>
            더 예전 풀이
          </button>
        </div>
      )}
      <p>
        직접 기록한 해결도 포함해요. 시간은 마지막 초기화 이후의 타이머 사용량(분:초)이며, 일시 정지와 시간
        초과분은 빠져요. 검산 입력은 풀이마다 다를 수 있어요.
      </p>
    </div>
  )
}

export function AttemptTimeline(props: Props) {
  const [open, setOpen] = useState(false)
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>같은 문제 풀이 변화</summary>
      {open && <Timeline {...props} />}
    </details>
  )
}
