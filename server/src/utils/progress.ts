import { pageFor } from './solvedAc.js'
import { ProblemError } from '../errors.js'
export async function fetchUserProblemProgress(handle: string, problemId: number) {
  if (!handle || problemId < 1)
    throw new ProblemError('시작 전에 백준 아이디를 지정해야 제출 기록을 확인할 수 있습니다.')
  const query = 'id:' + problemId + ' '
  const check = async (prefix: string) => {
    const result = await pageFor(query + prefix + '@' + handle, 1)
    return result.items.some((item) => item.problemId === problemId)
  }
  if (await check('')) return 'solved'
  if (await check('t')) return 'partial'
  throw new ProblemError(
    '공개 제출 기록을 찾지 못했습니다. 반영이 늦을 수 있으니 다시 시도하거나 직접 기록하세요.',
    409,
  )
}
