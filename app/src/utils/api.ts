import type { Session } from 'shared/types'
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}
export async function api<T>(url: string, payload?: object): Promise<T> {
  let response: Response
  try {
    response = await fetch('/api/' + url, {
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(35000),
      ...(payload
        ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }
        : {}),
    })
  } catch {
    throw new ApiError('서버와 연결할 수 없습니다. 네트워크를 확인하고 다시 동기화하세요.', 0)
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || !result)
    throw new ApiError(
      result?.error ||
        (response.status === 429
          ? '요청이 많습니다. 잠시 후 다시 시도하세요.'
          : '응답을 확인할 수 없습니다. 다시 연결하세요.'),
      response.status,
    )
  return result as T
}
let bootstrap: Promise<Session> | null = null
export function session() {
  bootstrap ??= api<Session>('config')
    .then((config) => {
      if (config.authorized || config.requiresKey) return config
      return api<Session>('session', {})
    })
    .finally(() => {
      bootstrap = null
    })
  return bootstrap
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : '처리하지 못했습니다. 다시 시도하세요.'
}
