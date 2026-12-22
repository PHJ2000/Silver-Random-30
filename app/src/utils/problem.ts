import type { Problem } from 'shared/types'

export const labels = { solved: '해결', partial: '부분 해결', failed: '미해결' }
export const checks = { checked: '출력 검산 완료', manual: '직접 기록', 'solved.ac': 'solved.ac 공개 이력' }
export const where = (p: Problem) =>
  p.exercise
    ? (p.studyDay ? p.studyDay + ' 공통 · ' : '') + '연습 ' + String(-p.problemId).padStart(2, '0')
    : '백준 #' + p.problemId
