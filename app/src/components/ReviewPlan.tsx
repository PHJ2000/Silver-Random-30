import type { ReviewPlan, ReviewStep, Run, StudyStage } from 'shared/types'
import type { Practice } from '../hooks/usePractice'
import { RetryButton } from './Review'

const stages = { due: '오늘 복습', later: '다음 일정', mastered: '복습 완료' }
const causes = { failed: '미해결', partial: '부분 풀이', hint: '힌트 사용', marked: '복습 표시' }
export const planScopes = Object.entries(stages)

export function PlanTabs({
  plan,
  scope,
  onSelect,
}: {
  plan?: ReviewPlan
  scope: string
  onSelect: (next: string) => void
}) {
  if (!(scope in stages))
    return (
      <div className="plan-intro row apart wraprow">
        <p>다시 풀 문제를 기한 순으로 모아 보세요.</p>
        <button onClick={() => onSelect('due')}>오늘 복습</button>
      </div>
    )
  return (
    <div className="stack tight plan-head">
      <div role="group" aria-label="내 복습 일정" className="plan-tabs">
        {planScopes.map(([key, label]) => (
          <button key={key} aria-pressed={scope === key} onClick={() => onSelect(key)}>
            {label} <strong>{plan?.counts[key as StudyStage] ?? '…'}</strong>
          </button>
        ))}
      </div>
      <details>
        <summary>복습 간격과 대상</summary>
        <p>
          부분 풀이, 미해결, 힌트를 썼거나 복습 표시한 문제를 한 번씩 보여 줍니다. 표시와 힌트 없이 해결하면
          그날부터 1일, 3일, 7일 뒤에 다시 연습합니다. 예정일보다 일찍 풀면 다음 단계로 넘어가지 않아요.
        </p>
        <p>
          위 숫자는 검색 전 문제 수입니다. 검색은 각 문제의 마지막 풀이에 적용합니다. 다시 풀기는 내 연습과
          순위 설정을 따릅니다.
        </p>
      </details>
    </div>
  )
}

export function PlanItem({
  step,
  today,
  app,
  run,
  expanded,
}: {
  step: ReviewStep
  today: string
  app: Practice
  run: Run
  expanded: boolean
}) {
  const due = step.due
  return (
    <div className="row apart wraprow plan-line">
      <div>
        <strong>
          {!due ? '복습 완료' : due === today ? '오늘' : `${due} · ${due < today ? '기한 지남' : '예정'}`}
        </strong>
        <span>
          {causes[step.cause]} · {step.passes} / 4회
        </span>
      </div>
      {!expanded && <RetryButton app={app} run={run} />}
    </div>
  )
}
