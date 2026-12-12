import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { sendDiscord, hasDiscord } from '../utils/discord.js'
const router = Router()
router.post('/discord/test', rateLimit({ windowMs: 60000, limit: 2 }), async (_req, res) => {
  if (!hasDiscord) return res.status(409).json({ error: '서버에 Discord 채널이 설정되지 않았습니다.' })
  if (!(await sendDiscord('실랜디 30 · 운영자가 설정한 채널 연결 확인')))
    return res.status(502).json({ error: 'Discord 알림을 전달하지 못했습니다.' })
  res.json({ ok: true })
})
export default router
