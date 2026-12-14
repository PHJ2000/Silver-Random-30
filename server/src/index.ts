import { base, local, root, port } from './config.js'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { rateLimit } from 'express-rate-limit'
import express, { type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import { ZodError } from 'zod'
import { db } from './db.js'
import problems from './routes/problems.js'
import runs from './routes/runs.js'
import leaderboard from './routes/leaderboard.js'
import webhook from './routes/webhook.js'
import config, { requireVisitor } from './routes/config.js'
import { startWeeklyJob } from './jobs/weekly.js'
import { ProblemError } from './errors.js'

export const app = express()
app.disable('x-powered-by')
app.use(
  helmet({
    strictTransportSecurity: local ? false : undefined,
    contentSecurityPolicy: {
      directives: {
        'upgrade-insecure-requests': local ? null : [],
        'connect-src': ["'self'"],
        'frame-ancestors': ["'none'"],
        'form-action': ["'self'"],
      },
    },
  }),
)
app.use((req, res, next) => {
  const dev = local && ['127.0.0.1', 'localhost'].includes(req.hostname)
  if (!dev && req.hostname !== base.hostname) return res.status(400).send('잘못된 호스트입니다.')
  if (!['GET', 'HEAD'].includes(req.method)) {
    const allowed = [base.origin]
    if (dev)
      for (const name of ['127.0.0.1', 'localhost'])
        for (const p of [String(port), '5173']) allowed.push('http://' + name + ':' + p)
    const origin = req.get('origin')
    if (
      (origin && !allowed.includes(origin)) ||
      ['cross-site', 'same-site'].includes(req.get('sec-fetch-site') || '')
    )
      throw new ProblemError('원래 페이지에서 다시 시도하세요.', 403)
    if (!req.is('application/json')) throw new ProblemError('JSON 본문이 필요합니다.', 415)
  }
  res.set('Cache-Control', 'no-store')
  next()
})
app.get('/health', (_req, res) => {
  db.prepare('SELECT id FROM visitors LIMIT 1').get()
  res.json({ ok: true })
})
app.use(express.json({ limit: '16kb' }))
app.use(
  '/api/session',
  rateLimit({ windowMs: 60000, limit: 36, message: { error: '잠시 후 다시 연결하세요.' } }),
)
app.use('/api', config)
app.use('/api', requireVisitor)
app.use(
  ['/api/problems/random', '/api/problems/daily'],
  rateLimit({
    windowMs: 60000,
    limit: 80,
    message: { error: '문제 요청이 많습니다. 잠시 후 다시 시도하세요.' },
  }),
)
app.use('/api/problems', problems)
app.use(
  '/api/runs',
  rateLimit({
    windowMs: 60000,
    limit: 150,
    skip: (req) => req.method === 'GET',
    message: { error: '풀이 요청이 많습니다. 잠시 후 다시 시도하세요.' },
  }),
)
app.use('/api/runs', runs)
app.use('/api/leaderboard', leaderboard)
app.use('/api/webhook', webhook)
app.use('/api', (_req, res) => res.status(404).json({ error: '지원하지 않는 요청입니다.' }))
const assets = path.join(root, 'app', 'dist')
if (fs.existsSync(path.join(assets, 'index.html'))) {
  app.use(express.static(assets))
  app.get(['/', '/history', '/settings', '/leaderboard', '/mini'], (_req, res) =>
    res.sendFile(path.join(assets, 'index.html')),
  )
}
const report: ErrorRequestHandler = (e, req, res, next) => {
  if (res.headersSent) return next(e)
  if (e instanceof ProblemError) return res.status(e.status).json({ error: e.message })
  if (e instanceof ZodError || e.status === 400)
    return res.status(400).json({ error: '입력 형식과 길이를 확인하세요.' })
  if (e.status === 413) return res.status(413).json({ error: '요청이 너무 큽니다.' })
  console.error('요청 처리 오류', e.code || e.name)
  res.status(500).json({ error: '처리 결과를 확인할 수 없습니다. 새로고침해 주세요.' })
}
app.use(report)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const job = startWeeklyJob()
  const server = app.listen(port, process.env.HOST || '127.0.0.1', () =>
    console.log('실랜디 30 · ' + base.origin),
  )
  const stop = () => {
    void job?.stop()
    server.close(() => db.close())
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
}
