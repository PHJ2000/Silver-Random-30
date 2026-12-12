import cron from 'node-cron'
import { timezone } from '../config.js'
import { monday, postWeeklyDiscordSummary } from '../routes/leaderboard.js'
import { hasDiscord } from '../utils/discord.js'

export function startWeeklyJob() {
  if (!hasDiscord || process.env.WEEKLY_REPORT !== 'true') return
  return cron.schedule(
    '1 0 * * 1',
    async () => {
      await postWeeklyDiscordSummary(monday().minus({ weeks: 1 }))
    },
    { timezone },
  )
}
