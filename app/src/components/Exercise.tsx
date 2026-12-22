import { useState } from 'react'
import { DocumentDuplicateIcon } from '@heroicons/react/24/outline'
import type { Problem } from 'shared/types'

export function Block({ label, value }: { label: string; value: string }) {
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
export function Statement({ problem }: { problem: Problem }) {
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
