import { Router, type Request, type RequestHandler } from 'express'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { db, atomic } from '../db.js'
import { key, hash, secure, timezone } from '../config.js'
import { hasDiscord } from '../utils/discord.js'
import { ProblemError } from '../errors.js'
import { z } from 'zod'

const cookie = secure ? '__Host-silver' : 'silver_session'
const gate = hash('gate\0' + key)
const life = 365 * 86400000
const router = Router()
db.exec(`CREATE TABLE IF NOT EXISTS browser_keys(
 digest TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES visitors(id), gate TEXT NOT NULL,expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS key_expiry ON browser_keys(expires);
CREATE TABLE IF NOT EXISTS restore_keys(
 owner TEXT PRIMARY KEY REFERENCES visitors(id),digest TEXT UNIQUE NOT NULL
);`)
function code(req: Request) {
  const raw = req.headers.cookie
    ?.split(';')
    .map((v) => v.trim())
    .find((s) => s.startsWith(cookie + '='))
    ?.slice(cookie.length + 1)
  return raw && /^[a-zA-Z0-9_-]{43}$/.test(raw) ? hash(raw) : ''
}
function identity(req: Request) {
  const row = db
    .prepare('SELECT owner,gate FROM browser_keys WHERE digest=? AND expires>?')
    .get(code(req), Date.now())
  return row?.owner as string | undefined
}
export const requireVisitor: RequestHandler = (req, res, next) => {
  const row = db
    .prepare('SELECT owner FROM browser_keys WHERE digest=? AND expires>? AND gate=?')
    .get(code(req), Date.now(), gate)
  if (!row) throw new ProblemError('다시 연결하세요.', 401)
  res.locals.owner = row.owner
  next()
}
const session = (authorized: boolean) => ({
  authorized,
  requiresKey: !!key,
  hasDiscordWebhook: hasDiscord,
  weeklyReport: hasDiscord && process.env.WEEKLY_REPORT === 'true',
  timezone,
  serverTime: Date.now(),
})
router.get('/config', (req, res) => {
  const active = !!db
    .prepare('SELECT 1 FROM browser_keys WHERE digest=? AND expires>? AND gate=?')
    .get(code(req), Date.now(), gate)
  res.json(session(active))
})
router.post('/session', (req, res) => {
  const data = z
    .object({
      key: z.string().max(512).optional(),
      restore: z
        .string()
        .regex(/^[\w-]{43}$/)
        .optional(),
    })
    .parse(req.body)
  const current = identity(req)
  const verified =
    current && db.prepare('SELECT 1 FROM browser_keys WHERE digest=? AND gate=?').get(code(req), gate)
  if (!verified && key && !timingSafeEqual(Buffer.from(hash(key)), Buffer.from(hash(data.key || ''))))
    throw new ProblemError('스터디 키를 확인하세요.', 401)
  let owner = current
  if (data.restore) {
    const match = db.prepare('SELECT owner FROM restore_keys WHERE digest=?').get(hash(data.restore))
    if (!match) throw new ProblemError('올바른 복구 코드가 아닙니다.', 401)
    owner = match.owner as string
  }
  const now = Date.now()
  if (!owner) {
    owner = randomBytes(24).toString('hex')
    db.prepare('INSERT INTO visitors(id,gate,created,seen) VALUES(?,?,?,?)').run(owner, gate, now, now)
  }
  const raw = randomBytes(32).toString('base64url')
  db.prepare('DELETE FROM browser_keys WHERE digest=? OR expires<=?').run(code(req), now)
  db.prepare('INSERT INTO browser_keys(digest,owner,gate,expires) VALUES(?,?,?,?)').run(
    hash(raw),
    owner,
    gate,
    now + life,
  )
  res.cookie(cookie, raw, { httpOnly: true, secure, sameSite: 'lax', maxAge: life, path: '/' })
  res.json(session(true))
})
router.post('/session/recovery', requireVisitor, (_req, res) => {
  const raw = randomBytes(32).toString('base64url')
  db.prepare(
    'INSERT INTO restore_keys(owner,digest) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET digest=excluded.digest',
  ).run(res.locals.owner, hash(raw))
  res.json({ restore: raw })
})
router.post('/session/logout', requireVisitor, (req, res) => {
  db.prepare('DELETE FROM browser_keys WHERE digest=?').run(code(req))
  res.clearCookie(cookie, { httpOnly: true, secure, sameSite: 'lax', path: '/' })
  res.json({ ok: true })
})
router.post('/session/erase', requireVisitor, (req, res) => {
  z.object({ confirm: z.literal('기록 삭제') })
    .strict()
    .parse(req.body)
  atomic(() => {
    for (const table of ['sessions_v2', 'candidates', 'restore_keys', 'browser_keys']) {
      db.prepare('DELETE FROM ' + table + ' WHERE owner=?').run(res.locals.owner)
    }
    db.prepare('DELETE FROM visitors WHERE id=?').run(res.locals.owner)
  })
  res.clearCookie(cookie, { httpOnly: true, secure, sameSite: 'lax', path: '/' })
  res.json({ ok: true })
})
export default router
