// Only the deployment's channel is reachable. Never accept a destination in the API.
export function validDiscord(value: string | undefined) {
  return (
    typeof value === 'string' &&
    /^https:\/\/discord\.com\/api\/webhooks\/\d{15,22}\/[a-zA-Z0-9_-]{40,160}$/.test(value)
  )
}
const endpoint = process.env.DISCORD_WEBHOOK_URL
export const hasDiscord = validDiscord(endpoint)
export async function sendDiscord(content: string) {
  if (!endpoint || !hasDiscord) return false
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ content: content.slice(0, 1900), allowed_mentions: { parse: [] } }),
    })
    await response.body?.cancel()
    return response.ok
  } catch {
    return false
  }
}
